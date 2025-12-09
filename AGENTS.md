# AGENTS.md

## Project Overview

Google Apps Script Web App that visualizes working locations (Home/Office/Other/OOO) for members of a user's contact groups using @event-calendar.

## Architecture

**Backend (Code.gs):**
- `doGet()` - Serves index.html via HtmlService
- `getContactGroups()` - People API, server-cached 10min, sorted alphabetically
- `getGroupMembers(groupId)` - People API, server-cached 10min
- `getEventsForMember(email, name, startDate, endDate)` - Calendar API
- `transformEvent()` - Maps workingLocation/outOfOffice to resource IDs

**Frontend (index.html):**
- @event-calendar v4 with `eventSources` pattern
- Views: Month, Week, Day, List, Resources (grid), Timeline
- Weekends hidden (`hiddenDays: [0, 6]`)
- Dark mode with system preference detection

**Client-side Caching (localStorage, 15min TTL):**
- `wlv_group_{groupId}` - Group members list
- `wlv_member_{email}` - Events with date range tracking
- Gap detection: only fetches missing date ranges
- Range merging: consolidates overlapping ranges

## APIs

- **People API**: ContactGroups.list (with groupFields), ContactGroups.get, People.getBatchGet
- **Calendar API**: Events.list with `eventTypes` and `fields` parameters

## Reference

The `calendar/` directory contains https://github.com/vkurko/calendar for API docs.
