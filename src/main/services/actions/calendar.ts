import { shell } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

export interface CalendarEventPayload {
  title: string;
  date?: string;
  time?: string;
  location?: string;
  description?: string;
  organizer?: string;
  url?: string;
}

/**
 * Generate a unique ID for the calendar event
 */
function generateUID(): string {
  return `auri-${Date.now()}-${Math.random().toString(36).substr(2, 9)}@auri.local`;
}

/**
 * Parse a date string into a Date object
 * Handles various formats like "March 15, 2025", "2025-03-15", "15/03/2025"
 */
function parseDate(dateStr: string): Date | null {
  if (!dateStr) return null;

  // Try native Date parsing first
  const parsed = new Date(dateStr);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  // Try common formats
  const formats = [
    // "March 15, 2025" or "March 15 2025"
    /(\w+)\s+(\d{1,2}),?\s+(\d{4})/,
    // "15 March 2025"
    /(\d{1,2})\s+(\w+)\s+(\d{4})/,
    // "15/03/2025" or "15-03-2025"
    /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/,
  ];

  const months: Record<string, number> = {
    january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
    july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
    jan: 0, feb: 1, mar: 2, apr: 3, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
  };

  for (const format of formats) {
    const match = dateStr.match(format);
    if (match) {
      // Handle "March 15, 2025" format
      if (isNaN(parseInt(match[1]))) {
        const month = months[match[1].toLowerCase()];
        if (month !== undefined) {
          return new Date(parseInt(match[3]), month, parseInt(match[2]));
        }
      }
      // Handle "15 March 2025" format
      else if (isNaN(parseInt(match[2]))) {
        const month = months[match[2].toLowerCase()];
        if (month !== undefined) {
          return new Date(parseInt(match[3]), month, parseInt(match[1]));
        }
      }
      // Handle "15/03/2025" format (assuming DD/MM/YYYY)
      else {
        return new Date(parseInt(match[3]), parseInt(match[2]) - 1, parseInt(match[1]));
      }
    }
  }

  return null;
}

/**
 * Parse a time string into hours and minutes
 * Handles formats like "7:00 PM", "19:00", "7pm"
 */
function parseTime(timeStr: string): { hours: number; minutes: number } | null {
  if (!timeStr) return null;

  // Match "7:00 PM", "7:00PM", "7 PM", "7PM"
  const match12 = timeStr.match(/(\d{1,2}):?(\d{2})?\s*(am|pm)/i);
  if (match12) {
    let hours = parseInt(match12[1]);
    const minutes = match12[2] ? parseInt(match12[2]) : 0;
    const isPM = match12[3].toLowerCase() === 'pm';

    if (isPM && hours !== 12) hours += 12;
    if (!isPM && hours === 12) hours = 0;

    return { hours, minutes };
  }

  // Match "19:00" or "19"
  const match24 = timeStr.match(/(\d{1,2}):?(\d{2})?/);
  if (match24) {
    const hours = parseInt(match24[1]);
    const minutes = match24[2] ? parseInt(match24[2]) : 0;
    if (hours >= 0 && hours <= 23) {
      return { hours, minutes };
    }
  }

  return null;
}

/**
 * Format a Date to ICS date-time format (YYYYMMDDTHHMMSS)
 */
function formatICSDateTime(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = '00';

  return `${year}${month}${day}T${hours}${minutes}${seconds}`;
}

/**
 * Format a Date to ICS date format (YYYYMMDD) for all-day events
 */
function formatICSDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}${month}${day}`;
}

/**
 * Escape text for ICS format
 */
function escapeICS(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

/**
 * Generate ICS file content for a calendar event
 */
function generateICS(event: CalendarEventPayload): string {
  const now = new Date();
  const uid = generateUID();

  // Parse date and time
  const eventDate = event.date ? parseDate(event.date) : new Date();
  const eventTime = event.time ? parseTime(event.time) : null;

  let startDate: Date;
  let endDate: Date;
  let isAllDay = false;

  if (eventDate) {
    startDate = new Date(eventDate);
    if (eventTime) {
      startDate.setHours(eventTime.hours, eventTime.minutes, 0, 0);
      // Default 1 hour duration
      endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
    } else {
      // All-day event
      isAllDay = true;
      startDate.setHours(0, 0, 0, 0);
      endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 1);
    }
  } else {
    // Default to now + 1 hour
    startDate = new Date(now.getTime() + 60 * 60 * 1000);
    endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Auri//Screenshot Assistant//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatICSDateTime(now)}`,
  ];

  // Add start/end dates
  if (isAllDay) {
    lines.push(`DTSTART;VALUE=DATE:${formatICSDate(startDate)}`);
    lines.push(`DTEND;VALUE=DATE:${formatICSDate(endDate)}`);
  } else {
    lines.push(`DTSTART:${formatICSDateTime(startDate)}`);
    lines.push(`DTEND:${formatICSDateTime(endDate)}`);
  }

  // Add event details
  lines.push(`SUMMARY:${escapeICS(event.title)}`);

  if (event.location) {
    lines.push(`LOCATION:${escapeICS(event.location)}`);
  }

  if (event.description) {
    lines.push(`DESCRIPTION:${escapeICS(event.description)}`);
  }

  if (event.url) {
    lines.push(`URL:${event.url}`);
  }

  if (event.organizer) {
    lines.push(`ORGANIZER:${escapeICS(event.organizer)}`);
  }

  lines.push('END:VEVENT');
  lines.push('END:VCALENDAR');

  return lines.join('\r\n');
}

/**
 * Create a calendar event and open it with the system's default calendar app
 */
export async function createCalendarEvent(payload: CalendarEventPayload): Promise<{ message: string; filePath: string }> {
  // Generate ICS content
  const icsContent = generateICS(payload);

  // Create temp file
  const tempDir = os.tmpdir();
  const fileName = `auri-event-${Date.now()}.ics`;
  const filePath = path.join(tempDir, fileName);

  // Write ICS file
  await fs.writeFile(filePath, icsContent, 'utf-8');

  // Open with system handler
  await shell.openPath(filePath);

  return {
    message: 'Calendar event created! Opening in your calendar app...',
    filePath,
  };
}
