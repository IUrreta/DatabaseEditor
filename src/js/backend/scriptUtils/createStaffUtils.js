import { queryDB } from "../dbManager";
import { countries_abreviations, inverted_countries_abreviations } from "./countries.js";
import { dateToExcel, excelToDate } from "./eidtStatsUtils";
import { buildFacePath, getFaceCount } from "./faceUtils.js";

const DRIVER_STAT_IDS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const STAFF_STAT_IDS = {
  1: [0, 1, 14, 15, 16, 17],
  2: [13, 25, 43],
  3: [19, 20, 26, 27, 28, 29, 30, 31],
  4: [11, 22, 23, 24]
};

const STAFF_TYPE_NAMES = {
  0: "Drivers",
  1: "Technical chiefs",
  2: "Race engineers",
  3: "H. of aerodynamics",
  4: "Sporting directors"
};

export function fetchRandomStaffDraft(typeStaffRaw, gameYear = "24", overrides = {}) {
  const typeStaff = normalizeStaffType(typeStaffRaw);
  const nationalityCode = String(overrides.nationality || "").toUpperCase();
  const gender = overrides.gender ?? randomInt(0, 1);
  const nationality = nationalityCode
    ? { ...fetchCountryLocaleWithFace(nationalityCode), name: inverted_countries_abreviations[nationalityCode] }
    : pickRandomNationality(gameYear);
  const faceData = buildRandomFaceForLocale(gender, nationality.staffNameLocale, typeStaff);
  const firstNameLocKey = pickRandomForename(gender, nationality.staffNameLocale);
  const fixedLastName = String(overrides.lastName || "").trim();
  const lastNameLocKey = fixedLastName ? `[STRING_LITERAL:Value=|${fixedLastName}|]` : pickRandomSurname(nationality.staffNameLocale);
  const firstName = extractNameToken(firstNameLocKey);
  const lastName = fixedLastName || extractNameToken(lastNameLocKey);
  const ageDetails = buildAgeDetails(typeStaff);
  const age = overrides.age ?? ageDetails.age;
  const retirementAge = Math.max(Number(age) + 4, ageDetails.retirementAge);
  const stats = buildRandomStats(typeStaff, overrides.statsProfile);
  const driverCode = typeStaff === 0 ? buildDriverCode(firstName, lastName) : "";
  const driverNumber = typeStaff === 0 ? pickAvailableDriverNumber() : 0;
  const statsArray = (typeStaff === 0)
    ? [...stats.values, stats.improvability, stats.aggression]
    : stats.values;

  return {
    draftId: `draft-${Date.now()}-${randomInt(1000, 9999)}`,
    draft: true,
    typeStaff: String(typeStaff),
    typeName: STAFF_TYPE_NAMES[typeStaff],
    gender,
    isGeneratedStaff: 1,
    firstName,
    lastName,
    firstNameLocKey,
    lastNameLocKey,
    name: `${firstName} ${lastName}`.trim(),
    nationality: nationality.code,
    countryId: nationality.countryId,
    countryName: nationality.name,
    staffNameLocale: nationality.staffNameLocale,
    faceType: faceData.faceType,
    faceIndex: faceData.faceIndex,
    ageType: faceData.ageType,
    facePath: faceData.facePath,
    stats: statsArray.join(" "),
    statsArray,
    age,
    retirement_age: retirementAge,
    marketability: typeStaff === 0 ? stats.marketability : undefined,
    improvability: typeStaff === 0 ? stats.improvability : undefined,
    aggression: typeStaff === 0 ? stats.aggression : undefined,
    driver_number: driverNumber,
    wants1: 0,
    superlicense: typeStaff === 0 ? 1 : 0,
    driver_code: driverCode,
    isRetired: 0,
    race_formula: 4,
    teamid: 0,
    mentality0: gameYear === "24" ? 2 : -1,
    mentality1: gameYear === "24" ? 2 : -1,
    mentality2: gameYear === "24" ? 2 : -1,
    global_mentality: gameYear === "24" ? 59 : -1
  };
}

export function fetchRandomStaffAttributes(typeStaffRaw, nameRaw = "", driverCodeRaw = "", driverNumberRaw = "", wants1Raw = "", superlicenseRaw = "") {
  const typeStaff = normalizeStaffType(typeStaffRaw);
  const stats = buildRandomStats(typeStaff);
  const statsArray = typeStaff === 0
    ? [...stats.values, stats.improvability, stats.aggression]
    : stats.values;
  const name = String(nameRaw || "").trim();
  const nameParts = name.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || "";
  const lastName = nameParts.slice(1).join(" ");

  return {
    typeStaff: String(typeStaff),
    stats: statsArray.join(" "),
    statsArray,
    marketability: typeStaff === 0 ? stats.marketability : undefined,
    driver_code: typeStaff === 0 ? (String(driverCodeRaw || "").trim() || buildDriverCode(firstName, lastName)) : undefined,
    driver_number: typeStaff === 0 ? (Number(driverNumberRaw) > 0 ? Number(driverNumberRaw) : pickAvailableDriverNumber()) : undefined,
    wants1: typeStaff === 0 ? (wants1Raw === "" ? 0 : Number(wants1Raw)) : undefined,
    superlicense: typeStaff === 0 ? (superlicenseRaw === "" ? 1 : Number(superlicenseRaw)) : undefined
  };
}

export function fetchRandomDraftForename(genderRaw, staffNameLocaleRaw) {
  const gender = Number(genderRaw);
  const staffNameLocale = Number(staffNameLocaleRaw);
  const genderText = gender === 1 ? "Female" : "Male";

  const firstNameLocKey = queryDB(`
    SELECT LocKey
    FROM Staff_ForenamePool
    WHERE LocKey LIKE ?
      AND Locale = ?
    ORDER BY RANDOM()
    LIMIT 1
  `, [`%StaffName_Forename_${genderText}_%`, staffNameLocale], "singleValue");

  const lastNameLocKey = pickRandomSurname(staffNameLocale);

  return {
    firstNameLocKey,
    firstName: extractNameToken(firstNameLocKey),
    lastNameLocKey,
    lastName: extractNameToken(lastNameLocKey)
  };
}

export function fetchCountryLocaleForCode(codeRaw) {
  return fetchCountryLocaleWithFace(codeRaw);
}

export function fetchCountryLocaleWithFace(codeRaw, genderRaw = null, typeStaffRaw = null) {
  const code = String(codeRaw || "").toUpperCase();
  const nationalityName = inverted_countries_abreviations[code] || "";
  const key = nationalityName.replace(/\s+/g, "");

  const row = queryDB(`
    SELECT CountryID, Name, StaffNameLocale
    FROM Countries
    WHERE Name LIKE ?
    LIMIT 1
  `, [`%[Nationality_${key}]%`], "singleRow");

  const staffNameLocale = row?.[2] ?? null;
  const response = {
    code,
    countryId: row?.[0] ?? null,
    countryName: nationalityName,
    staffNameLocale
  };

  if (genderRaw !== null && typeStaffRaw !== null && staffNameLocale !== null) {
    const faceData = buildRandomFaceForLocale(genderRaw, staffNameLocale, typeStaffRaw);
    response.faceType = faceData.faceType;
    response.faceIndex = faceData.faceIndex;
    response.ageType = faceData.ageType;
    response.facePath = faceData.facePath;
  }

  return response;
}

/**
 * INSERT that leaves out the columns this save's table doesn't have. F1 Manager 23 lacks a few
 * 2024 columns (mentality, marketability targets, custom team flag); all of them have defaults
 * in 2024, and the 23 tables give defaults to their own extra columns.
 */
function insertExistingColumns(table, row) {
  const existing = new Set(
    (queryDB(`PRAGMA table_info(${table})`, [], "allRows") || []).map(col => String(col[1]).toLowerCase())
  );
  const columns = Object.keys(row).filter(col => existing.has(col.toLowerCase()));
  queryDB(
    `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
    columns.map(col => row[col]),
    "run"
  );
}

export function createStaffBasicData(data) {
  const staffId = queryDB(`
    SELECT MAX(StaffID) + 1
    FROM Staff_BasicData
  `, [], "singleValue");
  const firstName = `[STRING_LITERAL:Value=|${data.firstName}|]`;
  const lastName = `[STRING_LITERAL:Value=|${data.lastName}|]`;
  const { dob, dobIso } = buildDobFromAge(data.age);

  insertExistingColumns("Staff_BasicData", {
    StaffID: staffId,
    FirstName: firstName,
    LastName: lastName,
    CountryID: data.countryId,
    DOB: dob,
    DOB_ISO: dobIso,
    Gender: data.gender,
    IsGeneratedStaff: 1,
    PhotoDay: 45340,
    FaceType: data.faceType,
    FaceIndex: data.faceIndex,
    AgeType: data.ageType,
    IsGeneratedForCustomTeam: 0,
  });

  return {
    draftId: data.draftId,
    staffId,
    dob,
    dobIso
  };
}

export function createStaffGameData(data, staffId) {
  insertExistingColumns("Staff_GameData", {
    StaffID: staffId,
    StaffType: data.typeStaff,
    RetirementAge: data.retirementAge,
    Retired: data.isRetired,
    PermaTraitSpawnBoost: 0,
    BestTeamFormula: null,
    BestF1PosInTeamSinceGameStart: 2,
    DevelopmentPlan: 0,
    ExpectedRankForTeam: 5,
    AchievementScore: 0,
    ExpectedQualityScore: 0,
    ExpectedTimeScore: 0,
  });
}

export function createStaffDriverData(data, staffId) {
  const statsParams = String(data.statsArray || "").split(" ");
  const improvability = statsParams[9];
  const aggression = statsParams[10];
  const driverCode = `[STRING_LITERAL:Value=|${data.driverCode}|]`;

  insertExistingColumns("Staff_DriverData", {
    StaffID: staffId,
    Improvability: improvability,
    Aggression: aggression,
    DriverCode: driverCode,
    WantsChampionDriverNumber: data.wantsChampionDriverNumber,
    LastKnownDriverNumber: null,
    AssignedCarNumber: null,
    HasSuperLicense: 1,
    HasWonF2: null,
    HasWonF3: null,
    HasRacedEnoughToJoinF1: 1,
    PerformanceEvaluationDay: null,
    Marketability: data.marketability,
    TargetMarketability: data.marketability,
    FeederSeriesAssignedCarNumber: null,
  });
}

export function createStaffState(staffId) {
  insertExistingColumns("Staff_State", {
    StaffID: staffId,
    UnspentXP: 0,
    XPGainedLastRace: 0,
    XPGainedLastWeek: 0,
    Mentality: 50,
    MentalityOpinion: 2,
  });
}

export function createStaffPerformanceStats(data, staffId) {
  const statsParams = String(data.statsArray || "").split(" ");
  const statIds = data.typeStaff === "0" ? DRIVER_STAT_IDS : STAFF_STAT_IDS[data.typeStaff];
  const statValues = data.typeStaff === "0"
    ? statsParams.slice(0, DRIVER_STAT_IDS.length)
    : statsParams;

  statIds.forEach((statId, index) => {
    queryDB(`
      INSERT INTO Staff_PerformanceStats (
        StaffID,
        StatID,
        Val,
        Max
      )
      VALUES (?, ?, ?, 100)
    `, [staffId, statId, statValues[index]], "run");
  });
}

export function createDraftStaff(data) {
  const basicData = createStaffBasicData(data);
  createStaffGameData(data, basicData.staffId);
  if (data.typeStaff === "0") {
    createStaffDriverData(data, basicData.staffId);
  }
  createStaffState(basicData.staffId);
  createStaffPerformanceStats(data, basicData.staffId);
  return basicData;
}

function normalizeStaffType(typeStaffRaw) {
  const typeStaff = Number(typeStaffRaw);
  if (!Number.isInteger(typeStaff) || typeStaff < 0 || typeStaff > 4) {
    throw new Error(`Invalid staff type: ${typeStaffRaw}`);
  }
  return typeStaff;
}

export function buildRandomFaceForLocale(gender, staffNameLocale, typeStaffRaw) {
  const typeStaff = normalizeStaffType(typeStaffRaw);
  const faceType = pickFaceType(staffNameLocale);
  const ageType = typeStaff === 0 ? 0 : 1;
  const faceIndex = randomInt(0, getFaceCount(gender, faceType, ageType) - 1);
  const facePath = buildFacePath(gender, faceType, faceIndex, ageType);

  return {
    faceType,
    faceIndex,
    ageType,
    facePath
  };
}

function pickFaceType(staffNameLocale) {
  const chances = queryDB(`
    SELECT FT0Chance, FT1Chance, FT2Chance, FT3Chance, FT4Chance
    FROM Staff_Enum_NameLocales
    WHERE Value = ?
  `, [staffNameLocale], "singleRow");
  const roll = Math.random();
  let accumulated = 0;

  for (let faceType = 0; faceType <= 4; faceType++) {
    accumulated += chances[faceType];
    if (roll <= accumulated) {
      return faceType;
    }
  }

  return 4;
}

function buildAgeDetails(typeStaff) {
  let minAge = 18;
  let maxAge = 38;
  let minRetirementGap = 4;
  let maxRetirementAge = 46;

  if (typeStaff === 1 || typeStaff === 3 || typeStaff === 4) {
    minAge = 32;
    maxAge = 66;
    minRetirementGap = 5;
    maxRetirementAge = 75;
  } else if (typeStaff === 2) {
    minAge = 24;
    maxAge = 60;
    minRetirementGap = 5;
    maxRetirementAge = 70;
  }

  const age = randomInt(minAge, maxAge);
  const retirementAge = randomInt(age + minRetirementGap, maxRetirementAge);

  return { age, retirementAge };
}

// profile (optional): { base: [min, max], stats: [min, max], improvability: [min, max], marketabilityBonus }
function buildRandomStats(typeStaff, profile = {}) {
  const statIDs = typeStaff === 0 ? DRIVER_STAT_IDS : STAFF_STAT_IDS[typeStaff];
  const [baseMin, baseMax] = profile.base || [64, typeStaff === 0 ? 92 : 90];
  const [statMin, statMax] = profile.stats || [64, 100];
  const base = pickBaseRating(baseMin, baseMax);
  const spread = typeStaff === 0 ? 12 : 10;
  const values = statIDs.map(() => statAroundBase(base, spread, { min: statMin, max: statMax }));
  const improvability = profile.improvability
    ? randomInt(profile.improvability[0], profile.improvability[1])
    : statAroundBase(base, 22, { min: 0, max: 100 });
  const marketabilityBase = base + (profile.marketabilityBonus || 0);

  return {
    values,
    improvability: typeStaff === 0 ? improvability : undefined,
    aggression: typeStaff === 0 ? statAroundBase(base, 22, { min: 0, max: 100 }) : undefined,
    marketability: typeStaff === 0 ? statAroundBase(marketabilityBase, 25, { min: 0, max: 100 }) : undefined
  };
}

function pickRandomForename(gender, staffNameLocale = null) {
  const genderText = gender === 1 ? "Female" : "Male";
  const locKey = queryDB(`
    SELECT LocKey
    FROM Staff_ForenamePool
    WHERE LocKey LIKE ?
      AND Locale = ?
    ORDER BY RANDOM()
    LIMIT 1
  `, [`%StaffName_Forename_${genderText}_%`, staffNameLocale], "singleValue");

  if (locKey) return locKey;

  return "[STRING_LITERAL:Value=|New|]";
}

function pickRandomSurname(staffNameLocale = null) {
  const locKey = queryDB(`
    SELECT LocKey
    FROM Staff_SurnamePool
    WHERE LocKey IS NOT NULL
      AND Locale = ?
    ORDER BY RANDOM()
    LIMIT 1
  `, [staffNameLocale], "singleValue");

  if (locKey) return locKey;

  return "[STRING_LITERAL:Value=|Person|]";
}

function pickRandomNationality(gameYear) {
  let year = String(gameYear || "").trim();
  if (year === "2024") year = "24";
  if (year === "2023") year = "23";

  if (year === "24") {
    const row = queryDB(`
      SELECT CountryID, Name, StaffNameLocale
      FROM Countries
      WHERE Name LIKE '%[Nationality_%'
      ORDER BY RANDOM()
      LIMIT 1
    `, [], "singleRow");

    const match = String(row?.[1] || "").match(/(?<=\[Nationality_)[^\]]+/);
    const nationalityName = match ? match[0].replace(/(?<!^)([A-Z])/g, " $1") : "";
    const code = fetchCountryCode(nationalityName);
    return { countryId: row?.[0] ?? null, code, name: nationalityName, staffNameLocale: row?.[2] ?? null };
  }

  const nationalityRaw = queryDB(`
    SELECT Nationality
    FROM Staff_BasicData
    WHERE Nationality IS NOT NULL
      AND Nationality != ''
    ORDER BY RANDOM()
    LIMIT 1
  `, [], "singleValue");

  const nationalityName = String(nationalityRaw || "").replace(/(?<!^)([A-Z])/g, " $1");
  const code = fetchCountryCode(nationalityName);
  return { countryId: null, code, name: nationalityName, staffNameLocale: null };
}

function fetchCountryCode(nationalityName) {
  return countries_abreviations[nationalityName] || "";
}

function pickAvailableDriverNumber() {
  const available = queryDB(`
    SELECT Number
    FROM Staff_DriverNumbers
    WHERE CurrentHolder IS NULL
    ORDER BY RANDOM()
    LIMIT 1
  `, [], "singleValue");

  return available || 0;
}

function buildDriverCode(firstName, lastName) {
  const compactSurname = String(lastName || "").replace(/[^A-Za-z]/g, "").toUpperCase();
  const compact = compactSurname || String(firstName || "").replace(/[^A-Za-z]/g, "").toUpperCase();
  return (compact || "NEW").slice(0, 3).padEnd(3, "X");
}

function buildDobFromAge(age) {
  const currentDay = queryDB(`
    SELECT Day
    FROM Player_State
  `, [], "singleValue");
  const currentDate = excelToDate(currentDay);
  const dobDate = new Date(Date.UTC(
    currentDate.getUTCFullYear() - Number(age),
    currentDate.getUTCMonth(),
    currentDate.getUTCDate()
  ));

  return {
    dob: dateToExcel(dobDate),
    dobIso: formatDateIso(dobDate)
  };
}

function formatDateIso(date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function extractNameToken(value) {
  const stringValue = String(value || "");
  const literalMatch = stringValue.match(/\|([^|]+)\|/);
  if (literalMatch) {
    return literalMatch[1];
  }

  const forenameMatch = stringValue.match(/StaffName_Forename_(?:Male|Female)_(\w+)/);
  if (forenameMatch) {
    return removeTrailingDigits(forenameMatch[1]);
  }

  const surnameMatch = stringValue.match(/Staff(?:Name)?_Surname_(\w+)/);
  if (surnameMatch) {
    return removeTrailingDigits(surnameMatch[1]);
  }

  return "New";
}

function removeTrailingDigits(value) {
  return String(value || "").replace(/\d+$/, "");
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clampInt(n, min, max) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function pickBaseRating(min, max) {
  const u = (Math.random() + Math.random()) / 2;
  return clampInt(min + u * (max - min), min, max);
}

function statAroundBase(base, spread, { min, max }) {
  const delta = (Math.random() - Math.random()) * spread;
  return clampInt(base + delta, min, max);
}
