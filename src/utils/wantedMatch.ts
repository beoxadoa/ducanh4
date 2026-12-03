import { WantedPerson } from '../types';
import { extractBirthYear } from '../db/storage';

function normalizeName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ');
}

function normalizeCccd(value: string): string {
  return (value || '').replace(/\D/g, '');
}

export function findWantedMatches(
  candidate: {
    cccd?: string;
    fullName?: string;
    birthDate?: string;
    birthYear?: number;
  },
  wantedPersons: WantedPerson[]
): WantedPerson[] {
  if (!wantedPersons || wantedPersons.length === 0) return [];

  const candCccd = normalizeCccd(candidate.cccd || '');
  const candName = normalizeName(candidate.fullName || '');
  const candYear = candidate.birthDate
    ? extractBirthYear(candidate.birthDate, candidate.birthYear || 0)
    : candidate.birthYear || 0;

  return wantedPersons.filter((w) => {
    const wCccd = normalizeCccd(w.cccd);
    if (candCccd.length >= 9 && wCccd.length >= 9 && candCccd === wCccd) {
      return true;
    }
    if (candName && candYear > 1900) {
      const wName = normalizeName(w.fullName);
      const wYear = w.birthDate
        ? extractBirthYear(w.birthDate, w.birthYear)
        : w.birthYear;
      if (wName && wYear > 1900 && candName === wName && candYear === wYear) {
        return true;
      }
    }
    return false;
  });
}
