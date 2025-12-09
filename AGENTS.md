# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Google Apps Script Web App that visualizes working locations (Home/Office/Other/OOO) for members of a user's contact groups using the @event-calendar library.

## Architecture

**Backend (Code.gs):**
- `doGet()` - Serves index.html via HtmlService
- `getContactGroups()` - Fetches user's contact groups via People API (cached 10min)
- `getGroupMembers(groupId)` - Returns `{ members, truncated, total }` (cached 10min)
- `getEventsForMember(email, name, startDate, endDate)` - Fetches working location + OOO events
- `fetchEventsForType()` - Queries Calendar API with optimized `fields` parameter
- `transformEvent()` - Converts Google Calendar events to EventCalendar format

**Frontend (index.html):**
- Uses @event-calendar v4 from jsdelivr CDN
- Uses `eventSources` pattern for lazy fetching
- Per-member localStorage cache with range merging (15min TTL)
- Dark mode with system preference detection
- Resources: home, office, other, vacation (with emoji labels)
- Views: Timeline, Month, Week, Day, List

**Client-side Caching:**
- Cache key: `wlv_member_{email}` in localStorage
- Stores fetched date ranges + events per member
- Gap detection: only fetches missing date ranges
- Range merging: consolidates overlapping/adjacent ranges
- 15-minute TTL per member

## Constants (CONFIG in Code.gs)

```javascript
CACHE_TTL_GROUPS: 600           // 10 minutes
MAX_CONTACT_GROUPS: 100         // People API page size
MAX_GROUP_MEMBERS_FETCH: 1000   // Max members from group
MAX_MEMBERS_TO_PROCESS: 200     // People.getBatchGet limit
MIN_OOO_DURATION_MS: 7200000    // 2 hours - filter short OOO
```

## APIs Used

- **People API**: ContactGroups.list, ContactGroups.get, People.getBatchGet
- **Calendar API**: Events.list with `eventTypes: ['workingLocation']` and `eventTypes: ['outOfOffice']`

## Deployment

1. Create project at script.google.com
2. Add People API and Calendar API via Services menu
3. Deploy as Web App: Execute as "User accessing", Access "Domain"

## Reference

The `calendar/` directory contains a clone of https://github.com/vkurko/calendar for API reference.
