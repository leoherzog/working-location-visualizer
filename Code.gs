// Constants
const CONFIG = {
  CACHE_TTL_GROUPS: 600,        // 10 minutes
  CACHE_TTL_EVENTS: 900,        // 15 minutes
  CACHE_MAX_SIZE: 100000,       // 100KB limit for ScriptCache
  MAX_CONTACT_GROUPS: 100,      // People API page size
  MAX_GROUP_MEMBERS_FETCH: 1000, // Max members to retrieve from group
  MAX_MEMBERS_TO_PROCESS: 200,  // People.getBatchGet limit
  MIN_OOO_DURATION_MS: 2 * 60 * 60 * 1000  // 2 hours - filter out shorter OOO events
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Working Location Visualizer');
}

function getContactGroups() {
  const cache = CacheService.getScriptCache();
  const key = 'groups_' + Session.getActiveUser().getEmail();
  let data = cache.get(key);
  if (data) return JSON.parse(data);

  const response = People.ContactGroups.list({ pageSize: CONFIG.MAX_CONTACT_GROUPS });
  const groups = (response.contactGroups || [])
    .filter(g => g.groupType === 'USER_CONTACT_GROUP')
    .map(g => ({ resourceName: g.resourceName, name: g.name, memberCount: g.memberCount }));

  cache.put(key, JSON.stringify(groups), CONFIG.CACHE_TTL_GROUPS);
  return groups;
}

function getEvents(groupId, startDate, endDate) {
  const cache = CacheService.getScriptCache();
  const userEmail = Session.getActiveUser().getEmail();
  const cacheKey = 'events_' + userEmail + '_' + groupId + '_' + startDate.substring(0, 10) + '_' + endDate.substring(0, 10);

  let cached = cache.get(cacheKey);
  if (cached) return JSON.parse(cached);

  const group = People.ContactGroups.get(groupId, { maxMembers: CONFIG.MAX_GROUP_MEMBERS_FETCH });
  if (!group.memberResourceNames) return { events: [], truncated: false, total: 0 };

  const totalMembers = group.memberResourceNames.length;
  const truncated = totalMembers > CONFIG.MAX_MEMBERS_TO_PROCESS;

  const people = People.People.getBatchGet({
    resourceNames: group.memberResourceNames.slice(0, CONFIG.MAX_MEMBERS_TO_PROCESS),
    personFields: 'names,emailAddresses'
  });

  const members = (people.responses || [])
    .filter(r => r.person?.emailAddresses?.length)
    .map(r => ({
      name: r.person.names?.[0]?.displayName || 'Unknown',
      email: r.person.emailAddresses[0].value
    }));

  const start = new Date(startDate);
  const end = new Date(endDate);

  const events = [];
  members.forEach(member => {
    events.push(...fetchEventsForType(member, 'workingLocation', start, end));
    events.push(...fetchEventsForType(member, 'outOfOffice', start, end));
  });

  const result = {
    events: events,
    truncated: truncated,
    total: totalMembers,
    processed: Math.min(totalMembers, CONFIG.MAX_MEMBERS_TO_PROCESS)
  };

  const jsonData = JSON.stringify(result);
  if (jsonData.length < CONFIG.CACHE_MAX_SIZE) {
    cache.put(cacheKey, jsonData, CONFIG.CACHE_TTL_EVENTS);
  }
  return result;
}

function fetchEventsForType(member, eventType, start, end) {
  try {
    const response = Calendar.Events.list(member.email, {
      eventTypes: [eventType],
      timeMin: start.toISOString(),
      timeMax: end.toISOString(),
      singleEvents: true,
      fields: 'items(id,start,end,workingLocationProperties)'
    });
    let items = response.items || [];

    // Filter out short OOO events (< 2 hours)
    if (eventType === 'outOfOffice') {
      items = items.filter(e => {
        if (e.start.date) return true;  // All-day events always included
        const duration = new Date(e.end.dateTime) - new Date(e.start.dateTime);
        return duration >= CONFIG.MIN_OOO_DURATION_MS;
      });
    }

    return items.map(e => transformEvent(e, member, eventType));
  } catch (err) {
    // Log error for debugging while gracefully handling inaccessible calendars
    console.warn(`Failed to fetch ${eventType} for ${member.email}: ${err.message}`);
    return [];
  }
}

function transformEvent(event, member, eventType) {
  const locationMap = { homeOffice: 'home', officeLocation: 'office' };
  const resourceId = eventType === 'outOfOffice'
    ? 'vacation'
    : locationMap[event.workingLocationProperties?.type] || 'other';

  return {
    id: member.email + '_' + event.id,
    title: member.name,
    start: event.start.dateTime || event.start.date,
    end: event.end.dateTime || event.end.date,
    allDay: !!event.start.date,
    resourceId: resourceId
  };
}
