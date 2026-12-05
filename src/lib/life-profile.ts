import { PROFILE } from "./profile";

export interface BirthProfile {
  firstName: string;
  middleName: string;
  lastName: string;
  year: number;
  month: number;
  day: number;
  time: string;
  place: string;
}

export const DEFAULT_PROFILE: BirthProfile = {
  firstName: PROFILE.firstName,
  middleName: PROFILE.middleName,
  lastName: PROFILE.lastName,
  year: PROFILE.birthYear,
  month: PROFILE.birthMonth,
  day: PROFILE.birthDay,
  time: PROFILE.birthTime,
  place: `${PROFILE.birthCity}, ${PROFILE.birthState}`,
};
