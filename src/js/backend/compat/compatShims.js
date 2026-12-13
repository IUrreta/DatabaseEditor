// What an older save needs to look like a 2024 one (see schemaCompat.js).
// Each entry is applied only when the database lacks what it provides.
//
// Kinds:
//  - { table, addColumns }   existing table missing some columns
//  - { table, from, ... }    table that doesn't exist, built from another one
//  - { table, empty, columns } table of a feature the game doesn't have (starts empty)
//
// Sources for the differences: F1 Manager 2022 saves (Staff_CommonData instead of
// Staff_BasicData/Staff_GameData, Parts_DesignStatValues, no F2/F3 races, no sprints)
// and F1 Manager 2023 saves (country names instead of Countries.CountryID).

// Countries: 2024 has CountryID + EnumName; older games only have the name, which is
// already the enum-style key ("UnitedKingdom"). Use the rowid as a stable id.
const COUNTRY_ID_OF = (nameExpr) => `(SELECT c.rowid FROM main."Countries" c WHERE c."Name" = ${nameExpr})`;
const COUNTRY_NAME_OF = (idExpr) => `(SELECT c."Name" FROM main."Countries" c WHERE c.rowid = ${idExpr})`;
// Writing CountryID (2024 style) or Nationality (2023 style) both end up in Nationality.
const NATIONALITY_FROM_COUNTRY_ID = {
    update: `CASE WHEN NEW."CountryID" IS NOT OLD."CountryID"
        THEN COALESCE(${COUNTRY_NAME_OF(`NEW."CountryID"`)}, NEW."Nationality") ELSE NEW."Nationality" END`,
    insert: `COALESCE(${COUNTRY_NAME_OF(`NEW."CountryID"`)}, NEW."Nationality")`,
};

// Races_Tracks.Country is a display name ("Great Britain"); Countries uses enum names.
const TRACK_COUNTRY_NAME = (expr) => `(CASE ${expr}
    WHEN 'Kingdom of Bahrain' THEN 'Bahrain'
    WHEN 'Great Britain' THEN 'UnitedKingdom'
    WHEN 'USA' THEN 'UnitedStates'
    WHEN 'Abu Dhabi' THEN 'UnitedArabEmirates'
    ELSE REPLACE(${expr}, ' ', '') END)`;

// 2023 added F2/F3: every results/standings table gained RaceFormula. In an older save
// everything is F1, so expose RaceFormula = 1 and silently drop writes for F2/F3.
const F1_ONLY = { insertWhen: "NEW.RaceFormula IS NULL OR NEW.RaceFormula = 1" };
const raceFormula = (table, keys, extra = {}) => ({
    table, keys, ...F1_ONLY, addColumns: { RaceFormula: "1", ...extra },
});

// Same layout as Races_Results (used for sprint/feature races, which 2022 doesn't have).
const RESULT_COLUMNS = `SeasonID INTEGER, RaceID INTEGER, FinishingPos INTEGER, DriverID INTEGER,
    TeamID INTEGER, Laps INTEGER, Time REAL, FastestLap REAL, Points INTEGER, DNF INTEGER,
    SuccessfulOvertakes INTEGER, FailedOvertakes INTEGER, SuccessfulDefends INTEGER,
    FailedDefends INTEGER, LapsDuringSafetyCar INTEGER, LapsDuringVirtualSafetyCar INTEGER,
    StartingPos INTEGER, FuelUsed REAL, SafetyCarDeployments INTEGER, VirtualSafetyCarDeployments INTEGER,
    ChampionshipPoints INTEGER, RaceTime REAL, LapCount INTEGER, GridPenalty INTEGER,
    Performance REAL, RaceFormula INTEGER`;

export const COMPAT_SHIMS = [
    // ---------------------------------------------------------------- countries (2022, 2023)
    { table: "Countries", addColumns: { CountryID: "t.rowid", EnumName: "t.\"Name\"" }, keys: ["Name"] },
    {
        table: "Races_Tracks",
        addColumns: {
            CountryID: COUNTRY_ID_OF(TRACK_COUNTRY_NAME(`t."Country"`)),
            // F2/F3 rounds don't exist before 2023.
            isF2Race: "0",
            IsF3Race: "0",
        },
        keys: ["TrackID"],
    },

    // ---------------------------------------------------------------- staff
    // 2023 has Staff_BasicData with the nationality as a name; 2024 adds CountryID.
    {
        table: "Staff_BasicData",
        addColumns: { CountryID: COUNTRY_ID_OF(`t."Nationality"`) },
        keys: ["StaffID"],
        overrides: { Nationality: NATIONALITY_FROM_COUNTRY_ID },
    },
    // 2022 keeps all of this in Staff_CommonData; 2023+ splits it in two tables.
    {
        table: "Staff_BasicData",
        from: "Staff_CommonData",
        keys: { StaffID: "StaffID" },
        upsert: true,
        deletes: true,
        columns: {
            StaffID: "s.StaffID",
            FirstName: "s.FirstName",
            LastName: "s.LastName",
            Nationality: "s.Nationality",
            CountryID: COUNTRY_ID_OF("s.Nationality"),
            DOB: "s.DOB",
            DOB_ISO: "s.DOB_ISO",
            Gender: "s.Gender",
            IsGeneratedStaff: "s.IsGeneratedStaff",
            IsGeneratedForCustomTeam: "0",
            FaceType: "s.FaceType",
            FaceIndex: "s.FaceIndex",
            AgeType: "0",
            PhotoDay: "s.PhotoDay",
            ProfileText: "s.ProfileText",
        },
        writes: {
            FirstName: {}, LastName: {}, DOB: {}, DOB_ISO: {}, Gender: {},
            IsGeneratedStaff: {}, FaceType: {}, FaceIndex: {}, PhotoDay: {}, ProfileText: {},
            Nationality: NATIONALITY_FROM_COUNTRY_ID,
        },
    },
    {
        table: "Staff_GameData",
        from: "Staff_CommonData",
        keys: { StaffID: "StaffID" },
        upsert: true,
        deletes: true,
        columns: {
            StaffID: "s.StaffID",
            StaffType: "s.StaffType",
            UnspentXP: "s.UnspentXP",
            XPGainedLastRace: "s.XPGainedLastRace",
            XPGainedLastWeek: "s.XPGainedLastWeek",
            Morale: "s.Morale",
            Patience: "s.Patience",
            RetirementAge: "s.RetirementAge",
            Retired: "s.Retired",
            PermaTraitSpawnBoost: "s.PermaTraitSpawnBoost",
            BaseMorale: "s.BaseMorale",
            BestTeamFormula: "s.BestTeamFormula",
            BestF1PosInTeamSinceGameStart: "s.BestF1PosInTeamSinceGameStart",
            DevelopmentPlan: "NULL",
        },
        writes: {
            StaffType: {}, UnspentXP: {}, XPGainedLastRace: {}, XPGainedLastWeek: {}, Morale: {},
            Patience: {}, RetirementAge: {}, Retired: {}, PermaTraitSpawnBoost: {}, BaseMorale: {},
            BestTeamFormula: {}, BestF1PosInTeamSinceGameStart: {},
        },
    },

    // ---------------------------------------------------------------- races (2022)
    { table: "Races", addColumns: { WeekendType: "0" }, keys: ["RaceID"] },
    raceFormula("Races_Results", ["Season", "RaceID", "DriverID"], {
        SafetyCarDeployments: "0", VirtualSafetyCarDeployments: "0", GridPenalty: "0", Performance: "NULL",
    }),
    raceFormula("Races_QualifyingResults", ["SeasonID", "RaceID", "QualifyingStage", "DriverID"], { ChampionshipPoints: "0", SprintShootout: "0", GridPenalty: "0" }),
    raceFormula("Races_PracticeResults", ["SeasonID", "RaceID", "PracticeSession", "DriverID"]),
    raceFormula("Races_DriverStandings", ["SeasonID", "DriverID"]),
    raceFormula("Races_TeamStandings", ["SeasonID", "TeamID"]),
    { table: "Races_SprintResults", empty: true, columns: RESULT_COLUMNS },
    { table: "Races_FeatureRaceResults", empty: true, columns: RESULT_COLUMNS },
    {
        table: "Races_PitCrewStandings", empty: true,
        columns: "SeasonID INTEGER, TeamID INTEGER, Points INTEGER, Position INTEGER, LastPointsChange INTEGER, LastPositionChange INTEGER, RaceFormula INTEGER",
    },

    // ---------------------------------------------------------------- staff (2022)
    { table: "Staff_DriverData", addColumns: { HasSuperLicense: "1", FeederSeriesAssignedCarNumber: "NULL", Marketability: "NULL" }, keys: ["StaffID"] },
    {
        // 2023 added a breakout clause at the end of the contract (also the shape the 2023 inserts use).
        table: "Staff_Contracts",
        onlyIfColumnCount: 25, // 2024 restructured contracts completely: leave those alone
        addColumns: { BreakoutClause: "0", BreakoutClauseOpinion: "1", BreakoutClauseOpinionStr: "'[OPINION_STRING_NEUTRAL]'" },
    },
    // Driver records: per-formula since 2023, sprint wins since 2023.
    { table: "Staff_Driver_RaceRecordPerSeason", addColumns: { TotalSprintWins: "0" }, keys: ["StaffID", "SeasonID", "TeamID"] },
    { table: "Staff_Driver_RaceRecordSinceGameStart", addColumns: { Formula: "1", TotalSprintWins: "0" }, keys: ["StaffID"], insertWhen: "NEW.Formula IS NULL OR NEW.Formula = 1" },
    // Career before the save started: 2022 calls it Staff_Driver_RaceRecord (F1 only, read-only here).
    {
        table: "Staff_Driver_RaceRecordBeforeGameStart",
        from: "Staff_Driver_RaceRecord",
        keys: { StaffID: "StaffID" },
        columns: {
            StaffID: "s.StaffID", FirstRace: "s.FirstRace", FirstRaceTrackID: "s.FirstRaceTrackID", LastRace: "s.LastRace",
            LastRaceTrackID: "s.LastRaceTrackID", FirstWin: "s.FirstWin", FirstWinTrackID: "s.FirstWinTrackID", LastWin: "s.LastWin",
            LastWinTrackID: "s.LastWinTrackID", FirstPodium: "s.FirstPodium", FirstPodiumTrackID: "s.FirstPodiumTrackID", FirstPoints: "s.FirstPoints",
            FirstPointsTrackID: "s.FirstPointsTrackID", TotalStarts: "s.TotalStarts", TotalFinishes: "s.TotalFinishes", BestQualifying: "s.BestQualifying",
            BestQualifyingYear: "s.BestQualifyingYear", BestQualifyingTrackID: "s.BestQualifyingTrackID", BestFinish: "s.BestFinish", BestFinishYear: "s.BestFinishYear",
            BestFinishTrackID: "s.BestFinishTrackID", TotalPoles: "s.TotalPoles", TotalWins: "s.TotalWins", TotalPodiums: "s.TotalPodiums",
            TotalPointsScoringFinishes: "s.TotalPointsScoringFinishes", TotalPointsScored: "s.TotalPointsScored", TotalFastestLaps: "s.TotalFastestLaps", BestChampionPlace: "s.BestChampionPlace",
            BestChampionshipYear: "s.BestChampionshipYear", TotalChampionshipWins: "s.TotalChampionshipWins", TotalChampionshipPodiums: "s.TotalChampionshipPodiums",
            TotalSprintWins: "0", Formula: "1",
        },
    },
    // 2023 has the table, without the per-formula split.
    { table: "Staff_Driver_RaceRecordBeforeGameStart", addColumns: { Formula: "1" }, keys: ["StaffID"], insertWhen: "NEW.Formula IS NULL OR NEW.Formula = 1" },
    // Mentality arrived in 2024: no data, the editor shows defaults.
    { table: "Staff_State", empty: true, columns: "StaffID INTEGER PRIMARY KEY, Mentality INTEGER, MentalityOpinion INTEGER" },
    { table: "Staff_NarrativeData", empty: true, columns: "StaffID INTEGER, TeamID INTEGER, GenSource INTEGER" },
    {
        table: "Staff_ContractOffers", empty: true,
        columns: `StaffID INTEGER, TeamID INTEGER, ContractState INTEGER, PosInTeam INTEGER, OfferDay INTEGER,
            Salary INTEGER, SalaryOpinion INTEGER, EndSeason INTEGER, LengthOpinion INTEGER, ExpirationDay INTEGER`,
    },
    { table: "Staff_Enum_ContractState", empty: true, columns: "Value INTEGER, Name TEXT" },
    { table: "Staff_Mentality_AreaOpinions", empty: true, columns: "StaffID INTEGER, Category INTEGER, Opinion INTEGER, Value REAL" },
    { table: "Staff_Mentality_Statuses", empty: true, columns: "StaffID INTEGER, Status INTEGER, Opinion INTEGER, Value REAL" },
    { table: "Staff_Mentality_Events", empty: true, columns: "StaffID INTEGER, Event INTEGER, Opinion INTEGER, Value REAL" },
    { table: "Staff_PitCrew_DevelopmentPlan", empty: true, columns: "TeamID INTEGER, Day INTEGER" },

    // ---------------------------------------------------------------- parts (2022)
    // 2022 stores design stats by StatID; later games call it PartStat.
    {
        table: "Parts_Designs_StatValues",
        from: "Parts_DesignStatValues",
        keys: { DesignID: "DesignID", PartStat: "StatID" },
        deletes: true,
        // Same columns and order as the 2023/2024 table.
        columns: {
            DesignID: "s.DesignID", PartStat: "s.StatID", Value: "s.Value", UnitValue: "s.UnitValue",
            Emphasis: "s.Emphasis", ExpertiseGain: "s.ExpertiseGain", ExpertiseEffect: "s.ExpertiseEffect",
        },
        writes: { Value: {}, UnitValue: {}, Emphasis: {}, ExpertiseGain: {}, ExpertiseEffect: {} },
    },
    {
        table: "Parts_TeamExpertise",
        addColumns: { PartStat: "t.StatID" },
        keys: ["TeamID", "PartType", "StatID"],
        overrides: { StatID: { insert: "COALESCE(NEW.StatID, NEW.PartStat)" } },
    },
    // Later games append columns we only need as placeholders, so `INSERT ... VALUES` with
    // the newer column count works. Only for the 2022 layout (exact column count).
    { table: "Parts_Items", onlyIfColumnCount: 7, addColumns: { LastEquippedCar: "NULL", CompatExtra1: "NULL" }, keys: ["ItemID"] },
    { table: "Parts_Designs", onlyIfColumnCount: 19, addColumns: { CompatExtra1: "NULL" }, keys: ["DesignID"] },

    // ---------------------------------------------------------------- teams / player (2022)
    { table: "Teams_Colours", empty: true, columns: "TeamID INTEGER, ColourID INTEGER, Colour INTEGER" },
    { table: "Player_History", empty: true, columns: "TeamID INTEGER, StartDay INTEGER, EndDay INTEGER" },
    { table: "Player_Record", empty: true, columns: "StartSeason INTEGER" },
];
