import { inverted_countries_abreviations } from "../backend/scriptUtils/countries";
import { getCustomTeamLogo } from "./teamCustomization.js";
import { Command } from "../backend/command.js";
import bootstrap from "bootstrap/dist/js/bootstrap.bundle.min.js";
import { team_dict, mentalityModifiers, teamOrder, mentality_dict, combined_dict, logos_disc } from "./config";
import { colors_dict } from "./head2head";
import { attachHold } from "./renderer";
import { insert_space, manageColor, format_name } from "./transfers";
import Chart from 'chart.js/auto';
import { getFlagUrl } from "./flags.js";


let driverStatTitle = document.getElementById("driverStatsTitle")
export let statPanelShown = 0;
export let typeOverall = "driver";
export let typeEdit;
let oldNum;
let editStatsItems = [];
let timer;
let statsRadarChart = null;
const clearIcon2 = document.querySelector("#filterContainer .bi-x");

let isComparisonModeActive = false;
let firstDriverStats = null;
let secondDriverStats = null;
let numbersAvailable = [];

const compareButton = document.getElementById('compareButton');
const addStaffButton = document.getElementById("addStaffButton");
const genderSwapButton = document.getElementById("genderSwapButton");
const nationalityButton = document.getElementById("nationalityButton");
const nationalityMenu = document.getElementById("nationalityMenu");
const generatedStaffFaceGalleryModalEl = document.getElementById("generatedStaffFaceGalleryModal");
const plusBtn = document.querySelector('.age-holder .bi-plus');
const minusBtn = document.querySelector('.age-holder .bi-dash');
const ageSpan = document.querySelector('.age-holder .actual-age');
const plusR = document.querySelector('.retirement-age .bi-plus');
const minusR = document.querySelector('.retirement-age .bi-dash');
const inputR = document.querySelector('.retirement-age .actual-retirement');
const exportStaffButton = document.getElementById("exportStaffButton");
const importStaffButton = document.getElementById("importStaffButton");

let plusNumberBtn = document.querySelector('.number-buttons .bi-plus');
let minusNumberBtn = document.querySelector('.number-buttons .bi-dash');
let numberSpan = document.querySelector('.number-holder');
let currentDraftId = null;
let generatedFaceGalleryRequest = 0;
let pendingCreatedStaffId = null;

const staffTypeConfig = {
    "0": { label: "Drivers", spaceStats: "driverStats" },
    "1": { label: "Technical chiefs", spaceStats: "chiefStats" },
    "2": { label: "Race engineers", spaceStats: "engineerStats" },
    "3": { label: "H. of aerodynamics", spaceStats: "aeroStats" },
    "4": { label: "Sporting directors", spaceStats: "directorStats" }
};

function initNationalityDropdown() {
    if (!nationalityMenu) return;

    nationalityMenu.innerHTML = "";

    const entries = Object.entries(inverted_countries_abreviations || {})
        .filter(([code, name]) => !!code && !!name)
        .sort((a, b) => String(a[1]).localeCompare(String(b[1])));

    const frag = document.createDocumentFragment();
    entries.forEach(([code, name]) => {
        const item = document.createElement("a");
        item.className = "redesigned-dropdown-item nationality-item";
        item.dataset.code = code;

        const img = document.createElement("img");
        img.src = getFlagUrl(code);
        img.alt = code;

        const text = document.createElement("span");
        text.textContent = name;

        item.appendChild(img);
        item.appendChild(text);

        item.addEventListener("click", function () {
            const profile = document.querySelector(".clicked");
            if (!profile) return;

            profile.dataset.nationality = code;
            document.querySelector(".driver-info-driver-flag").src = getFlagUrl(code);
            document.querySelector(".flag-text").textContent = inverted_countries_abreviations[code] || code;
            requestCountryLocaleUpdate(profile, code, profile.dataset.gender, profile.dataset.type);
        });

        frag.appendChild(item);
    });

    nationalityMenu.appendChild(frag);
}

export function setStatPanelShown(value) {
    statPanelShown = value;
}

export function setTypeOverall(value) {
    typeOverall = value;
}

export function setTypeEdit(value) {
    typeEdit = value;
}

/**
 * Removes all the staff from their list
 */
export function removeStatsDrivers(staffOnly = false) {
    document.querySelectorAll(".staff-list").forEach(function (elem) {
        if (elem.id === "fulldriverlist" && staffOnly === false) {
            elem.innerHTML = ""
        }
        else if (elem.id !== "fulldriverlist") {
            elem.innerHTML = ""
        }
    })
}

/**
 * Places the drivers that the backend fetched on the driver list
 * @param {Object} driversArray Object with all the drivers that the backend fetched
 */
export function place_drivers_editStats(driversArray) {
    let divPosition;
    driversArray.forEach((driver) => {
        divPosition = "fulldriverlist"

        let newDiv = document.createElement("div");
        let ovrDiv = document.createElement("div");
        let ovrSpan = document.createElement("span");

        newDiv.className = "col normal-driver";
        newDiv.dataset.driverid = driver[1];
        let nameDiv = document.createElement("div");
        nameDiv.className = "name-div-edit-stats"
        newDiv.dataset.teamid = driver[2];
        newDiv.dataset.type = 0;
        let name = driver[0].split(" ")
        let spanName = document.createElement("span")
        let spanLastName = document.createElement("span")
        format_name(driver[0], name, spanName, spanLastName)
        newDiv.dataset.name = insert_space(name[0]) + " " + name.slice(1).join(" ")
        spanLastName.classList.add("bold-font")
        spanLastName.classList.add("surname")
        nameDiv.appendChild(spanName)
        nameDiv.appendChild(spanLastName)
        manageColor(newDiv, spanLastName)
        newDiv.appendChild(nameDiv)
        newDiv.classList.add(team_dict[driver[2]] + "-transparent")
        let statsString = '';

        for (let i = 5; i <= 15; i++) {
            statsString += driver[i] + ' ';
        }
        newDiv.dataset.stats = statsString;

        newDiv.dataset.superLicense = driver["superlicense"]
        newDiv.dataset.age = driver["age"]
        newDiv.dataset.retirement = driver["retirement_age"]
        newDiv.dataset.numWC = driver["wants1"]
        newDiv.dataset.number = driver["driver_number"]
        newDiv.dataset.raceFormula = driver["race_formula"]
        newDiv.dataset.driverCode = driver["driver_code"]
        newDiv.dataset.isRetired = driver[4]
        newDiv.dataset.isGeneratedStaff = String(driver["isGeneratedStaff"] ?? 0)
        newDiv.dataset.gender = String(driver["gender"] ?? "")
        newDiv.dataset.faceType = driver["faceType"] ?? ""
        newDiv.dataset.faceIndex = driver["faceIndex"] ?? ""
        newDiv.dataset.ageType = driver["ageType"] ?? ""
        newDiv.dataset.facePath = driver["facePath"] ?? ""
        newDiv.dataset.countryId = driver["countryId"] ?? ""
        if (driver["nationality"] !== "") {
            newDiv.dataset.nationality = driver["nationality"]
        }
        if (driver["mentality0"] >= 0) {
            newDiv.dataset.mentality0 = driver["mentality0"]
            newDiv.dataset.mentality1 = driver["mentality1"]
            newDiv.dataset.mentality2 = driver["mentality2"]
            newDiv.dataset.globalMentality = driver["global_mentality"]
        }
        let mentality = driver["global_mentality"]

        newDiv.dataset.marketability = driver["marketability"]
        let ovr = calculateOverall(statsString, "driver")
        ovrSpan.textContent = ovr
        ovrDiv.appendChild(ovrSpan)
        ovrDiv.classList.add("bold-font")
        ovrDiv.classList.add("small-ovr")
        newDiv.appendChild(ovrDiv)
        newDiv.addEventListener('click', () => {
            if (!isComparisonModeActive) {
                let elementosClicked = document.querySelectorAll('.clicked');
                elementosClicked.forEach(item => item.classList.remove('clicked'));
                newDiv.classList.toggle('clicked');
                driverStatTitle.innerText = newDiv.dataset.name;
                load_stats(newDiv);
                if (statPanelShown == 0) {
                    document.getElementById("editStatsPanel").className = "left-panel-stats";
                    statPanelShown = 1;
                }
                recalculateOverall();
            } else if (isComparisonModeActive && firstDriverStats) {
                //remove clicked class from actual comparing driver
                let comparingDriver = document.querySelector('.comparing-driver');
                if (comparingDriver) {
                    comparingDriver.classList.remove('clicked', 'comparing-driver');

                    let nameDivOld = comparingDriver.children[0];
                    let comparingTagOld = nameDivOld.querySelector(".comparing-tag");
                    if (comparingTagOld) {
                        nameDivOld.removeChild(comparingTagOld);
                    }
                }
                //add clicked class
                newDiv.classList.add('clicked', 'comparing-driver');
                let nameDiv = newDiv.children[0];
                let comparingTag = document.createElement("span");
                let teamClass = team_dict[newDiv.dataset.teamid];
                comparingTag.className = `comparing-tag ${teamClass}`;
                comparingTag.textContent = "Comparing";
                nameDiv.appendChild(comparingTag);
                secondDriverStats = newDiv.dataset.stats;
                updateComparisonUI();
            }
        });
        document.getElementById(divPosition).appendChild(newDiv)


    })

    document.querySelector("#edit_stats").querySelectorAll(".custom-input-number").forEach(function (elem) {
        elem.addEventListener("change", function () {
            if (elem.value > 100) {
                elem.value = 100;
            }
            handleAttributesChanged()
        });
    });

    manage_order(0)

}

export function initStatsDrivers() {
    editStatsItems = [...document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')].map(el => {
        const first = el.children[0]?.children[0]?.textContent || "";
        const last = el.children[0]?.children[1]?.textContent || "";
        return { el, name: (first + last).toLowerCase() };
    });
}



/**
 * Places the staff that the backend fetched on their respective staff list
 * @param {Object} staffArray Object with all the staff that the backend fetched
 */
export function place_staff_editStats(staffArray) {
    let divPosition;

    staffArray.forEach((staff) => {
        let statsString = '';

        if (staff[3] == 1) {
            divPosition = "fullTechnicalList"
            for (let i = 4; i <= 9; i++) {
                statsString += staff[i] + ' ';
            }
        }
        else if (staff[3] == 2) {
            divPosition = "fullEngineerList"
            for (let i = 4; i <= 6; i++) {
                statsString += staff[i] + ' ';
            }
        }
        else if (staff[3] == 3) {
            divPosition = "fullAeroList"
            for (let i = 4; i <= 11; i++) {
                statsString += staff[i] + ' ';
            }
        }
        else if (staff[3] == 4) {
            divPosition = "fullDirectorList"
            for (let i = 4; i <= 7; i++) {
                statsString += staff[i] + ' ';
            }
        }
        statsString = statsString.slice(0, -1);


        let newDiv = document.createElement("div");
        let ovrDiv = document.createElement("div");
        let ovrSpan = document.createElement("span")


        newDiv.className = "col normal-driver";
        newDiv.dataset.driverid = staff[1];
        newDiv.dataset.type = staff[3];
        let nameDiv = document.createElement("div");
        nameDiv.className = "name-div-edit-stats"
        newDiv.dataset.teamid = staff[2];
        let name = staff[0].split(" ")
        let spanName = document.createElement("span")
        let spanLastName = document.createElement("span")
        format_name(staff[0], name, spanName, spanLastName)
        newDiv.dataset.name = insert_space(name[0]) + " " + name.slice(1).join(" ")
        spanLastName.classList.add("bold-font")
        spanLastName.classList.add("surname")
        nameDiv.appendChild(spanName)
        nameDiv.appendChild(spanLastName)
        manageColor(newDiv, spanLastName)
        newDiv.appendChild(nameDiv)
        newDiv.classList.add(team_dict[staff[2]] + "-transparent")
        newDiv.dataset.stats = statsString;

        newDiv.dataset.age = staff["age"]
        newDiv.dataset.retirement = staff["retirement_age"]
        newDiv.dataset.raceFormula = staff["race_formula"]
        newDiv.dataset.isRetired = staff["is_retired"] ?? 0
        newDiv.dataset.isGeneratedStaff = String(staff["isGeneratedStaff"] ?? 0)
        newDiv.dataset.gender = String(staff["gender"] ?? "")
        newDiv.dataset.faceType = staff["faceType"] ?? ""
        newDiv.dataset.faceIndex = staff["faceIndex"] ?? ""
        newDiv.dataset.ageType = staff["ageType"] ?? ""
        newDiv.dataset.facePath = staff["facePath"] ?? ""
        newDiv.dataset.countryId = staff["countryId"] ?? ""
        if (staff["nationality"] !== "") {
            newDiv.dataset.nationality = staff["nationality"]
        }
        if (staff["mentality0"] >= 0) {
            newDiv.dataset.mentality0 = staff["mentality0"]
            newDiv.dataset.mentality1 = staff["mentality1"]
            newDiv.dataset.mentality2 = staff["mentality2"]
            newDiv.dataset.globalMentality = staff["global_mentality"]
        }
        let mentality = staff["global_mentality"]
        let ovr = calculateOverall(statsString, "staff")
        ovrSpan.textContent = ovr

        ovrDiv.appendChild(ovrSpan)
        ovrDiv.classList.add("bold-font")
        ovrDiv.classList.add("small-ovr")
        newDiv.appendChild(ovrDiv)
        newDiv.addEventListener('click', () => {
            if (!isComparisonModeActive) {
                let elementosClicked = document.querySelectorAll('.clicked');
                elementosClicked.forEach(item => item.classList.remove('clicked'));
                newDiv.classList.toggle('clicked');
                driverStatTitle.innerText = newDiv.dataset.name;
                load_stats(newDiv);
                if (statPanelShown == 0) {
                    document.getElementById("editStatsPanel").className = "left-panel-stats";
                    statPanelShown = 1;
                }
                recalculateOverall();
            } else if (isComparisonModeActive && firstDriverStats) {
                //remove clicked class from actual comparing driver
                let comparingDriver = document.querySelector('.comparing-driver');
                if (comparingDriver) {
                    comparingDriver.classList.remove('clicked', 'comparing-driver');

                    let nameDivOld = comparingDriver.children[0];
                    let comparingTagOld = nameDivOld.querySelector(".comparing-tag");
                    if (comparingTagOld) {
                        nameDivOld.removeChild(comparingTagOld);
                    }
                }
                //add clicked class
                newDiv.classList.add('clicked', 'comparing-driver');
                let nameDiv = newDiv.children[0];
                let comparingTag = document.createElement("span");
                let teamClass = team_dict[newDiv.dataset.teamid];
                comparingTag.className = `comparing-tag ${teamClass}`;
                comparingTag.textContent = "Comparing";
                nameDiv.appendChild(comparingTag);
                secondDriverStats = newDiv.dataset.stats;
                updateComparisonUI();
            }
        });

        document.getElementById(divPosition).appendChild(newDiv)

    })

}

function getMentalityModifier(mentality) {
    let keys = Object.keys(mentalityModifiers).map(Number).sort((a, b) => a - b);

    let nextKey = keys.find(key => key > mentality);

    return nextKey !== undefined ? mentalityModifiers[nextKey] : null;
}

/**
 * changes the overall placed in the overall square
 */
function recalculateOverall() {
    let stats = ""
    document.querySelectorAll(".elegible").forEach(function (elem) {
        stats += elem.value + " "
    })
    stats = stats.slice(0, -1);
    let oldovr = document.getElementById("ovrholder").innerHTML;
    let ovr = calculateOverall(stats, typeOverall);
    if (oldovr > ovr) {
        document.getElementById("ovrholder").innerHTML = ovr;
        document.getElementById("ovrholder").className = "overall-holder bold-font alertNeg";
        setTimeout(() => {
            document.getElementById("ovrholder").className = "overall-holder bold-font"
        }, 300);
    }
    else if (oldovr < ovr) {
        document.getElementById("ovrholder").innerHTML = ovr;
        document.getElementById("ovrholder").className = "overall-holder bold-font alertPos";
        setTimeout(() => {
            document.getElementById("ovrholder").className = "overall-holder bold-font"
        }, 300);
    }

}

/**
 * eventListeenr for the confirm button for the stats
 */


/**
 * Gets the named with a space between name and lastname
 * @param {*} html element with the name bad formatted
 * @returns the name formatted
 */
export function getName(html) {
    let name = ""
    html.querySelectorAll('span').forEach(function (elem) {
        name += elem.innerText + " "
    })

    name = name.slice(0, -1)

    return name;

}

/**
 * Mathematic calculations to get a staff's overall value
 * @param {string} stats all stats spearated by a space between them
 * @param {string} type type of staff
 * @returns the number of his overall value
 */
export function calculateOverall(stats, type) {
    let statsArray = stats.split(" ").map(Number);
    let rating;
    if (type === "driver") {
        let cornering = statsArray[0];
        let braking = statsArray[1];
        let control = statsArray[2];
        let smoothness = statsArray[3];
        let adaptability = statsArray[4];
        let overtaking = statsArray[5];
        let defence = statsArray[6];
        let reactions = statsArray[7];
        let accuracy = statsArray[8];

        rating = (cornering + braking * 0.75 + reactions * 0.5 + control * 0.75 + smoothness * 0.5 + accuracy * 0.75 + adaptability * 0.25 + overtaking * 0.25 + defence * 0.25) / 5;
    }
    else if (type === "staff") {
        let suma = 0;
        for (let i = 0; i < statsArray.length; i++) {
            suma += statsArray[i];
        }
        rating = suma / statsArray.length;
    }
    return Math.round(rating)
}

function updateStat(input, increment) {
    let val = parseInt(input.value) + increment;
    if (val > 100) val = 100;
    if (val < 0) val = 0;
    input.value = val;
    manage_stat_bar(input, val);
    handleAttributesChanged();
}

function handleAttributesChanged() {
    recalculateOverall();
    refreshStatsRadarFromInputs();
}

function requestRandomStaffDraft(typeStaff) {
    new Command("fetchRandomStaffDraft", { typeStaff }).execute();
}

function requestRandomDraftAttributes(draft, typeStaff) {
    if (!draft) return;

    new Command("fetchRandomStaffAttributes", {
        draftId: draft.dataset.driverid,
        typeStaff,
        name: draft.dataset.name,
        driverCode: draft.dataset.driverCode,
        driverNumber: draft.dataset.number,
        wants1: draft.dataset.numWC,
        superlicense: draft.dataset.superLicense
    }).execute();
}

function requestRandomDraftForename(draft, gender) {
    if (!draft) return;

    new Command("fetchRandomDraftForename", {
        draftId: draft.dataset.driverid,
        gender,
        staffNameLocale: draft.dataset.staffNameLocale
    }).execute();
}

function requestCountryLocaleUpdate(profile, code, gender, typeStaff) {
    if (!profile) return;

    new Command("fetchCountryLocaleForCode", {
        draftId: profile.dataset.isDraft === "1" ? profile.dataset.driverid : "",
        profileId: profile.dataset.driverid,
        code,
        gender,
        typeStaff
    }).execute();
}

function refreshStatsRadarFromInputs(name = "") {
    const graphInputArray = document.querySelectorAll(".elegible");
    const pairs = Array.from(graphInputArray).map(input => {
        const labelEl = input.parentNode?.parentNode?.querySelector("span.bold-font");
        return {
            labelFull: (labelEl?.textContent || "").trim(),
            value: Number(input.value)
        };
    });
    const excluded = new Set(["growth", "aggression", "aggresion", "marketability"]);
    const filtered = pairs.filter(pair => !excluded.has(pair.labelFull.toLowerCase()));
    const labelsArray = filtered.map(pair => pair.labelFull.slice(0, 3).toUpperCase());
    const valuesArray = filtered.map(pair => pair.value);
    const datasetName = name || document.querySelector("#driverStatsTitle textarea")?.value || document.querySelector(".clicked")?.dataset?.name || "Stats";

    if (!statsRadarChart ||
        statsRadarChart.data.labels.length !== labelsArray.length ||
        statsRadarChart.data.labels.some((label, index) => label !== labelsArray[index])) {
        createStatsRadarChart(labelsArray);
        statsRadarChart.config._fullLabels = filtered.map(pair => pair.labelFull);
    }

    updateStatsRadarData(valuesArray, 0, cssVar("--new-primary"), datasetName.split(" ").pop());
}

function syncGeneratedFacePreview(profile) {
    syncExportStaffButton(profile);

    const previewButton = getGeneratedFacePreviewButton();
    const previewImage = previewButton?.querySelector("img");
    if (!previewButton || !previewImage) return;

    const showPreview = canExportStaffProfile(profile);

    previewButton.classList.toggle("d-none", !showPreview);
    if (!showPreview) return;

    const facePath = profile?.dataset?.facePath || "";
    previewButton.dataset.facePath = facePath;
    previewButton.dataset.faceType = profile.dataset.faceType || "";
    previewButton.dataset.faceIndex = profile.dataset.faceIndex || "";
    previewButton.dataset.ageType = profile.dataset.ageType || "";
    previewButton.dataset.gender = profile.dataset.gender || "";
    previewButton.dataset.personName = profile.dataset.name || "Generated staff";
    previewImage.src = facePath;
    previewImage.alt = `${profile.dataset.name} face`;
}

function canExportStaffProfile(profile) {
    const isGeneratedStaff = profile?.dataset?.isGeneratedStaff === "1";
    const facePath = profile?.dataset?.facePath || "";
    return !isComparisonModeActive && isGeneratedStaff && facePath !== "";
}

function syncExportStaffButton(profile) {
    if (!exportStaffButton) return;
    exportStaffButton.classList.toggle("d-none", !canExportStaffProfile(profile));
}

function normalizeImportedStaffData(rawData) {
    if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
        throw new Error("Invalid staff JSON payload.");
    }

    const typeStaff = String(rawData.typeStaff ?? typeEdit ?? "0");
    if (!staffTypeConfig[typeStaff]) {
        throw new Error(`Invalid staff type: ${rawData.typeStaff}`);
    }

    const name = String(rawData.name ?? "").trim();
    const stats = String(rawData.stats ?? "").trim();
    if (!name || !stats) {
        throw new Error("Imported staff is missing required fields.");
    }

    const nationality = String(rawData.nationality ?? "").trim().toUpperCase();
    const gender = String(rawData.gender ?? 0);
    const facePath = String(rawData.facePath ?? "").trim();
    const isGeneratedStaff = String(rawData.isGeneratedStaff ?? 1);

    return {
        draftId: String(rawData.draftId ?? `import-${Date.now()}`),
        draft: true,
        name,
        typeStaff,
        stats,
        marketability: rawData.marketability ?? "",
        driver_code: rawData.driver_code ?? rawData.driverCode ?? "",
        driver_number: rawData.driver_number ?? rawData.number ?? 0,
        wants1: rawData.wants1 ?? rawData.numWC ?? 0,
        superlicense: rawData.superlicense ?? rawData.superLicense ?? 0,
        age: rawData.age ?? "",
        retirement_age: rawData.retirement_age ?? rawData.retirement ?? "",
        isRetired: rawData.isRetired ?? 0,
        nationality,
        gender,
        isGeneratedStaff,
        countryId: rawData.countryId ?? "",
        countryName: rawData.countryName ?? "",
        staffNameLocale: rawData.staffNameLocale ?? "",
        firstNameLocKey: rawData.firstNameLocKey ?? "",
        lastNameLocKey: rawData.lastNameLocKey ?? "",
        faceType: rawData.faceType ?? "",
        faceIndex: rawData.faceIndex ?? "",
        ageType: rawData.ageType ?? (typeStaff === "0" ? 0 : 1),
        facePath,
        teamid: 0,
        race_formula: rawData.race_formula ?? rawData.raceFormula ?? 4,
        mentality0: rawData.mentality0 ?? "",
        mentality1: rawData.mentality1 ?? "",
        mentality2: rawData.mentality2 ?? "",
        global_mentality: rawData.global_mentality ?? rawData.globalMentality ?? ""
    };
}


document.querySelectorAll(".attributes-panel .bi-plus").forEach(button => {
    let bar = button.parentNode.parentNode.parentNode.querySelector(".one-stat-progress");
    let statInput = button.parentNode.parentNode.querySelector("input");
    attachHold(button, statInput, +1, { min: 0, max: 99, progressEl: bar, onChange: handleAttributesChanged });
    handleAttributesChanged();
});

document.querySelectorAll(".attributes-panel .bi-dash").forEach(button => {
    let bar = button.parentNode.parentNode.parentNode.querySelector(".one-stat-progress");
    let statInput = button.parentNode.parentNode.querySelector("input");
    attachHold(button, statInput, -1, { min: 0, max: 99, progressEl: bar, onChange: handleAttributesChanged });
});

if (addStaffButton) {
    addStaffButton.addEventListener("click", function () {
        if (isComparisonModeActive) toggleComparisonMode();
        requestRandomStaffDraft(String(typeEdit ?? "0"));
    });
}

if (genderSwapButton) {
    genderSwapButton.addEventListener("click", function () {
        const draft = getCurrentDraftElement();
        if (!draft) return;

        const nextGender = draft.dataset.gender === "1" ? "0" : "1";
        draft.dataset.gender = nextGender;
        updateDraftControlVisibility(draft);
        requestRandomDraftForename(draft, nextGender);

        if (draft.dataset.nationality) {
            requestCountryLocaleUpdate(draft, draft.dataset.nationality, nextGender, draft.dataset.type);
        }
    });
}

initNationalityDropdown();

attachHold(plusBtn, ageSpan, +1, { min: 0, max: 100 });
attachHold(minusBtn, ageSpan, -1, { min: 0, max: 100 });

attachHold(plusR, inputR, +1, { min: 30, max: 80 });
attachHold(minusR, inputR, -1, { min: 30, max: 80 });

document.querySelector("#nameFilter").addEventListener("input", function (event) {
    const val = event.target.value;
    clearIcon2.classList.toggle("d-none", val === "");

    clearTimeout(timer);
    timer = setTimeout(() => {
        const q = val.trim().toLowerCase();
        if (!q) { for (const { el } of editStatsItems) el.classList.remove("d-none"); return; }
        for (const { el, name } of editStatsItems) el.classList.toggle("d-none", !name.includes(q));
    }, 150);
})

document.querySelectorAll(".text-filter-container .bi-x").forEach(function (elem) {
    elem.addEventListener("click", function () {
        let input = elem.parentNode.querySelector("input")
        input.value = ""
        elem.classList.add("d-none")
        let event = new Event('input', {
            bubbles: true,
            cancelable: true
        });
        input.dispatchEvent(event);
    })
})

document.querySelector("#filterIcon").addEventListener("click", function () {
    document.getElementById("edit_stats").querySelector(".category-filters").classList.toggle("show")
    document.getElementById("edit_stats").querySelector(".filter-container").classList.toggle("focused")
    if (document.getElementById("edit_stats").querySelector(".filter-container").classList.contains("focused")) {
        document.querySelector("#filterIcon").className = "bi bi-filter-circle-fill filter-icon"
    }
    else {
        document.querySelector("#filterIcon").className = "bi bi-filter-circle filter-icon"
    }
})

document.getElementById("edit_stats").querySelectorAll(".new-pills-filters").forEach(function (elem) {
    elem.addEventListener("click", function (event) {
        let isActive = elem.classList.contains('active');

        document.getElementById("edit_stats").querySelectorAll('.new-pills-filters').forEach(function (el) {
            el.classList.remove('active');
        });

        if (!isActive) {
            elem.classList.add('active');
        }
    })
})

document.querySelector("#F1filter").addEventListener("click", function (event) {
    if (!event.target.classList.contains("active")) {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            elem.classList.remove("d-none")
        })
    }
    else {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            if (parseInt(elem.dataset.raceFormula) === 1) {
                elem.classList.remove("d-none")
            }
            else {
                elem.classList.add("d-none")
            }
        })
    }
})

document.querySelector("#F2filter").addEventListener("click", function (event) {
    if (!event.target.classList.contains("active")) {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            elem.classList.remove("d-none")
        })
    }
    else {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            if (parseInt(elem.dataset.raceFormula) === 2) {
                elem.classList.remove("d-none")
            }
            else {
                elem.classList.add("d-none")
            }
        })
    }
})

document.querySelector("#F3filter").addEventListener("click", function (event) {
    if (!event.target.classList.contains("active")) {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            elem.classList.remove("d-none")
        })
    }
    else {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            if (parseInt(elem.dataset.raceFormula) === 3) {
                elem.classList.remove("d-none")
            }
            else {
                elem.classList.add("d-none")
            }
        })
    }
})

document.querySelector("#freefilter").addEventListener("click", function (event) {
    if (!event.target.classList.contains("active")) {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            elem.classList.remove("d-none")
        })
    }
    else {
        let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])')
        elements.forEach(function (elem) {
            if (parseInt(elem.dataset.raceFormula) === 4) {
                elem.classList.remove("d-none")
            }
            else {
                elem.classList.add("d-none")
            }
        })
    }
})

document.querySelector(".order-space").querySelectorAll("i").forEach(function (elem) {
    elem.addEventListener("click", function (event) {
        let parent = elem.parentNode
        let state = parent.dataset.state
        let orderNumUp = document.querySelector(".bi-sort-numeric-up-alt")
        let orderNumDown = document.querySelector(".bi-sort-numeric-down")
        parent.dataset.state = (parseInt(state) + 1) % 3
        if (parent.dataset.state == 0) {
            orderNumUp.classList.remove("active")
            orderNumUp.classList.remove("hidden")
            orderNumDown.classList.add("hidden")
        }
        else if (parent.dataset.state == 1) {
            orderNumDown.classList.add("hidden")
            orderNumDown.classList.add("active")
            orderNumUp.classList.add("active")
            orderNumUp.classList.remove("hidden")

        }
        else if (parent.dataset.state == 2) {
            orderNumUp.classList.remove("active")
            orderNumUp.classList.add("hidden")
            orderNumDown.classList.add("active")
            orderNumDown.classList.remove("hidden")
        }
        manage_order(parseInt(parent.dataset.state))
    })
})


/**
 * Adds eventListeners to all the elements of the staff dropdown
 */
export function listenersStaffGroups() {
    document.querySelectorAll('#staffMenu a').forEach(item => {
        item.addEventListener("click", function () {
            if (isComparisonModeActive) toggleComparisonMode();
            const staffButton = document.getElementById('staffDropdown');
            let staffSelected = item.innerText.trim();
            let staffCode = item.dataset.spacestats
            if (staffCode === "driverStats") {
                typeOverall = "driver"
                typeEdit = "0"
                document.getElementById("driverSpecialAttributes").classList.remove("d-none")
                document.querySelector("#superLicenseSwitch").classList.remove("d-none")
                document.querySelector("#driverCode").classList.remove("d-none")

                document.querySelector("#numberDetails").previousElementSibling.classList.remove("d-none")
                document.querySelector("#numberDetails").classList.remove("d-none")
                document.querySelector(".upper-section-stats").classList.add("showing-driver")
            }
            else {
                typeOverall = "staff"
                document.getElementById("driverSpecialAttributes").classList.add("d-none")
                document.querySelector("#superLicenseSwitch").classList.add("d-none")
                document.querySelector("#driverCode").classList.add("d-none")
                if (staffCode === "chiefStats") {
                    typeEdit = "1"
                }
                if (staffCode === "engineerStats") {
                    typeEdit = "2"
                }
                if (staffCode === "aeroStats") {
                    typeEdit = "3"
                }
                if (staffCode === "directorStats") {
                    typeEdit = "4"
                }

                document.querySelector("#numberDetails").previousElementSibling.classList.add("d-none")
                document.querySelector("#numberDetails").classList.add("d-none")
                document.querySelector(".upper-section-stats").classList.remove("showing-driver")

            }

            staffButton.querySelector(".dropdown-label").innerText = staffSelected;
            //uncapitalize the capital letters and remove the s at the end from the staff type to place it in the add button
            const typeNameNoCapital = staffSelected.replace(/([A-Z])/g, letter => ` ${letter}`).trim().toLowerCase().replace(/s$/, '');
            addStaffButton.querySelector("span").innerText = `Add ${typeNameNoCapital}`;
            change_elegibles(item.dataset.spacestats)
            document.querySelectorAll(".staff-list").forEach(function (elem) {
                elem.classList.add("d-none")
                if (item.dataset.list == elem.id) {
                    elem.classList.remove("d-none")
                }
            })
            document.querySelector(".left-panel-stats").classList.add("d-none")
            statPanelShown = 0;
        });

    });
    document.getElementById("driverStatsDrop").click()
}

function clickStaffGroupForType(typeStaff) {
    const typeToSpace = {
        "0": "driverStats",
        "1": "chiefStats",
        "2": "engineerStats",
        "3": "aeroStats",
        "4": "directorStats"
    };
    const targetSpace = typeToSpace[String(typeStaff ?? "0")] || "driverStats";
    const targetItem = document.querySelector(`#staffMenu a[data-spaceStats="${targetSpace}"]`);
    if (!targetItem) return;
    if (String(typeEdit) === String(typeStaff ?? "0")) return;
    targetItem.click();
}

function resetStatsFilters() {
    const nameFilter = document.querySelector("#nameFilter");
    if (nameFilter && nameFilter.value !== "") {
        nameFilter.value = "";
        nameFilter.dispatchEvent(new Event("input", {
            bubbles: true,
            cancelable: true
        }));
    }

    document.getElementById("edit_stats").querySelectorAll(".new-pills-filters").forEach(function (elem) {
        elem.classList.remove("active");
    });

    document.querySelectorAll('.normal-driver:not([data-is-draft="1"])').forEach(function (elem) {
        elem.classList.remove("d-none");
    });
}

function applyStaffTypeSelection(typeStaff) {
    // Deprecated: draft type switching should not affect the browse dropdown.
}

function getDraftContainer() {
    return document.querySelector(".staff-list:not(.d-none)") || document.getElementById("fulldriverlist") || document.getElementById("placeholder");
}

function getCurrentDraftElement() {
    return document.querySelector('.normal-driver[data-is-draft="1"]');
}

function removeCurrentDraftElement() {
    const draft = getCurrentDraftElement();
    if (draft) {
        draft.remove();
    }
    currentDraftId = null;
}

function createDraftElement(profile) {
    const newDiv = document.createElement("div");
    const ovrDiv = document.createElement("div");
    const ovrSpan = document.createElement("span");
    const nameDiv = document.createElement("div");
    const spanName = document.createElement("span");
    const spanLastName = document.createElement("span");
    const nameParts = profile.name.split(" ");

    newDiv.className = "col normal-driver draft-profile d-none";
    newDiv.dataset.isDraft = "1";
    newDiv.dataset.driverid = profile.draftId;
    newDiv.dataset.teamid = profile.teamid ?? 0;
    newDiv.dataset.type = profile.typeStaff;
    newDiv.dataset.name = profile.name;
    newDiv.dataset.gender = String(profile.gender ?? 0);
    newDiv.dataset.isGeneratedStaff = String(profile.isGeneratedStaff ?? 1);
    newDiv.dataset.staffNameLocale = profile.staffNameLocale ?? "";
    newDiv.dataset.firstNameLocKey = profile.firstNameLocKey ?? "";
    newDiv.dataset.lastNameLocKey = profile.lastNameLocKey ?? "";
    newDiv.dataset.countryId = profile.countryId ?? "";
    newDiv.dataset.countryName = profile.countryName ?? "";
    newDiv.dataset.createdStaffId = "";
    newDiv.dataset.faceType = profile.faceType ?? 0;
    newDiv.dataset.faceIndex = profile.faceIndex ?? 0;
    newDiv.dataset.ageType = profile.ageType ?? 0;
    newDiv.dataset.facePath = profile.facePath ?? "";
    newDiv.dataset.stats = profile.stats;
    newDiv.dataset.age = profile.age;
    newDiv.dataset.retirement = profile.retirement_age;
    newDiv.dataset.number = profile.driver_number ?? 0;
    newDiv.dataset.numWC = profile.wants1 ?? 0;
    newDiv.dataset.superLicense = profile.superlicense ?? 0;
    newDiv.dataset.driverCode = profile.driver_code ?? "";
    newDiv.dataset.isRetired = profile.isRetired ?? 0;
    newDiv.dataset.raceFormula = profile.race_formula ?? 4;
    newDiv.dataset.marketability = profile.marketability ?? "";
    newDiv.dataset.nationality = profile.nationality ?? "";
    newDiv.dataset.mentality0 = profile.mentality0 ?? "";
    newDiv.dataset.mentality1 = profile.mentality1 ?? "";
    newDiv.dataset.mentality2 = profile.mentality2 ?? "";
    newDiv.dataset.globalMentality = profile.global_mentality ?? "";

    nameDiv.className = "name-div-edit-stats";
    format_name(profile.name, nameParts, spanName, spanLastName);
    spanLastName.classList.add("bold-font", "surname");
    nameDiv.appendChild(spanName);
    nameDiv.appendChild(spanLastName);
    manageColor(newDiv, spanLastName);
    newDiv.appendChild(nameDiv);

    ovrSpan.textContent = calculateOverall(profile.stats, profile.typeStaff === "0" ? "driver" : "staff");
    ovrDiv.appendChild(ovrSpan);
    ovrDiv.classList.add("bold-font", "small-ovr");
    newDiv.appendChild(ovrDiv);

    return newDiv;
}

function updateDraftControlVisibility(div) {
    const isDraft = div?.dataset?.isDraft === "1";
    const allowsNationalityEdit = !isComparisonModeActive && (isDraft || div?.dataset?.isGeneratedStaff === "1");

    genderSwapButton?.classList.toggle("d-none", !isDraft);
    compareButton?.classList.toggle("d-none", isDraft);
    if (nationalityButton) {
        nationalityButton.disabled = !allowsNationalityEdit;
        if (!allowsNationalityEdit) {
            nationalityButton.classList.remove("open");
            nationalityButton.setAttribute("aria-expanded", "false");
        }
    }

    if (!isDraft || !genderSwapButton) return;

    const isFemale = div.dataset.gender === "1";
    const icon = genderSwapButton.querySelector("i");
    const label = genderSwapButton.querySelector(".button-text");
    icon.className = isFemale ? "bi bi-gender-female" : "bi bi-gender-male";
    label.textContent = isFemale ? "Female" : "Male";
}

function enterNameEditMode() {
    const button = document.querySelector("#editNameButton");
    if (button && !button.classList.contains("editing")) {
        button.click();
    }
}

export function isDraftProfileSelected() {
    return document.querySelector(".clicked")?.dataset?.isDraft === "1";
}

export function getDraftCreateData() {
    const draft = getCurrentDraftElement();
    const rawName = (document.querySelector("#driverStatsTitle textarea")?.value ?? draft?.dataset?.name ?? "").trim();
    const normalizedName = rawName.replace(/\s+/g, " ");
    const nameParts = normalizedName.split(" ");
    const firstName = nameParts[0] ?? "";
    const lastName = nameParts.slice(1).join(" ");
    const statsValues = Array.from(document.querySelectorAll(".elegible")).map(input => input.value);

    return {
        draftId: draft.dataset.driverid,
        createdStaffId: draft.dataset.createdStaffId ?? "",
        typeStaff: draft.dataset.type,
        firstName,
        lastName,
        countryId: draft.dataset.countryId,
        gender: draft.dataset.gender,
        faceType: draft.dataset.faceType,
        faceIndex: draft.dataset.faceIndex,
        ageType: draft.dataset.ageType,
        facePath: draft.dataset.facePath,
        age: document.querySelector(".actual-age").textContent,
        retirementAge: document.querySelector(".actual-retirement").textContent,
        isRetired: document.querySelector("#retiredInput").checked ? 1 : 0,
        statsArray: statsValues.join(" "),
        driverCode: document.querySelector("#driverCode textarea")?.value ?? document.querySelector("#driverCode").textContent,
        wantsChampionDriverNumber: document.querySelector("#driverNumber1").checked ? 1 : 0,
        marketability: document.getElementById("marketabilityInput")?.value ?? draft.dataset.marketability ?? ""
    };
}

export function applyDraftBasicDataCreated(payload) {
    const draft = getCurrentDraftElement();
    if (!draft) return;
    if (String(draft.dataset.driverid) !== String(payload.draftId)) return;

    draft.dataset.createdStaffId = payload.staffId;
    pendingCreatedStaffId = String(payload.staffId);
}

export function selectPendingCreatedStaff() {
    if (!pendingCreatedStaffId) return;

    const createdProfile = document.querySelector(`.normal-driver[data-driverid="${pendingCreatedStaffId}"]:not([data-is-draft="1"])`);
    if (!createdProfile) return;

    clickStaffGroupForType(createdProfile.dataset.type);

    //scroll to the created profile and select it
    createdProfile.scrollIntoView({ behavior: "smooth", block: "center" });

    pendingCreatedStaffId = null;
    createdProfile.click();
}

export function applyDraftRandomAttributes(payload) {
    const draft = getCurrentDraftElement();
    if (!draft) return;
    if (String(draft.dataset.driverid) !== String(payload.draftId)) return;

    draft.dataset.type = payload.typeStaff;
    draft.dataset.stats = payload.stats;

    if (payload.marketability !== undefined) {
        draft.dataset.marketability = payload.marketability;
    } else if (payload.typeStaff !== "0") {
        draft.dataset.marketability = "";
    }
    if (payload.driver_code !== undefined) {
        draft.dataset.driverCode = payload.driver_code;
    }
    if (payload.driver_number !== undefined) {
        draft.dataset.number = payload.driver_number;
    }
    if (payload.wants1 !== undefined) {
        draft.dataset.numWC = payload.wants1;
    }
    if (payload.superlicense !== undefined) {
        draft.dataset.superLicense = payload.superlicense;
    }

    load_stats(draft);
    recalculateOverall();
}

function setEditorStaffType(typeStaff) {
    const typeStr = String(typeStaff ?? "0");
    const config = staffTypeConfig[typeStr] || staffTypeConfig["0"];
    const isDriver = typeStr === "0";

    typeEdit = typeStr;
    typeOverall = isDriver ? "driver" : "staff";

    if (isDriver) {
        document.getElementById("driverSpecialAttributes").classList.remove("d-none");
        document.querySelector("#superLicenseSwitch").classList.remove("d-none");
        document.querySelector("#driverCode").classList.remove("d-none");

        document.querySelector("#numberDetails").previousElementSibling.classList.remove("d-none");
        document.querySelector("#numberDetails").classList.remove("d-none");
        document.querySelector(".upper-section-stats").classList.add("showing-driver");
    } else {
        document.getElementById("driverSpecialAttributes").classList.add("d-none");
        document.querySelector("#superLicenseSwitch").classList.add("d-none");
        document.querySelector("#driverCode").classList.add("d-none");

        document.querySelector("#numberDetails").previousElementSibling.classList.add("d-none");
        document.querySelector("#numberDetails").classList.add("d-none");
        document.querySelector(".upper-section-stats").classList.remove("showing-driver");
    }

    change_elegibles(config.spaceStats);
}

export function loadRandomStaffDraft(profile) {
    if (isComparisonModeActive) toggleComparisonMode();

    resetStatsFilters();
    removeCurrentDraftElement();
    const editNameButton = document.querySelector("#editNameButton");
    if (editNameButton?.classList.contains("editing")) {
        editNameButton.click();
    }
    setEditorStaffType(profile.typeStaff);

    document.querySelectorAll('.clicked').forEach(item => item.classList.remove('clicked'));

    const draftDiv = createDraftElement(profile);
    draftDiv.classList.add("clicked");
    getDraftContainer()?.appendChild(draftDiv);
    currentDraftId = profile.draftId;

    driverStatTitle.innerText = draftDiv.dataset.name;
    load_stats(draftDiv);
    if (statPanelShown == 0) {
        document.getElementById("editStatsPanel").className = "left-panel-stats";
        statPanelShown = 1;
    }
    recalculateOverall();
    enterNameEditMode();
}

export function applyDraftForenameUpdate(payload) {
    const draft = getCurrentDraftElement();
    if (!draft) return;
    if (String(draft.dataset.driverid) !== String(payload.draftId)) return;

    const firstName = payload.firstName || "";
    draft.dataset.firstNameLocKey = payload.firstNameLocKey || "";
    if (payload.lastNameLocKey) draft.dataset.lastNameLocKey = payload.lastNameLocKey || "";

    const currentLastName = (draft.dataset.name || "").split(" ").slice(1).join(" ").trim();
    const lastName = payload.lastName || currentLastName;
    const newName = `${firstName} ${lastName}`.trim();
    draft.dataset.name = newName;

    const nameDiv = draft.querySelector(".name-div-edit-stats");
    if (nameDiv) {
        nameDiv.innerHTML = "";
        const spanName = document.createElement("span");
        const spanLastName = document.createElement("span");
        const parts = newName.split(" ");
        format_name(newName, parts, spanName, spanLastName);
        spanLastName.classList.add("bold-font", "surname");
        nameDiv.appendChild(spanName);
        nameDiv.appendChild(spanLastName);
        manageColor(draft, spanLastName);
    }

    const nameTextarea = document.querySelector("#driverStatsTitle textarea");
    if (nameTextarea) {
        nameTextarea.value = newName;
    } else {
        driverStatTitle.textContent = newName;
    }
}

export function applyCountryLocaleUpdate(payload) {
    const profile = document.querySelector(".clicked");
    if (!profile) return;
    const payloadProfileId = payload.profileId ?? payload.draftId;
    if (String(profile.dataset.driverid) !== String(payloadProfileId)) return;

    profile.dataset.staffNameLocale = payload.staffNameLocale ?? "";
    profile.dataset.countryId = payload.countryId ?? "";
    profile.dataset.countryName = payload.countryName ?? "";
    applyProfileFaceData(profile, payload);
}

function applyProfileFaceData(profile, faceData) {
    if (!profile) return;

    if (faceData.faceType !== undefined) {
        profile.dataset.faceType = String(faceData.faceType);
    }
    if (faceData.faceIndex !== undefined) {
        profile.dataset.faceIndex = String(faceData.faceIndex);
    }
    if (faceData.ageType !== undefined) {
        profile.dataset.ageType = String(faceData.ageType);
    }
    if (faceData.facePath !== undefined) {
        profile.dataset.facePath = faceData.facePath || "";
    }

    if (!profile.classList.contains("clicked")) return;
    syncGeneratedFacePreview(profile);
}

if (importStaffButton) {
    importStaffButton.addEventListener("click", function () {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = "application/json,.json";
        input.addEventListener("change", function (event) {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = function (e) {
                try {
                    const content = e.target.result;
                    const parsedData = JSON.parse(content);
                    const importedProfile = normalizeImportedStaffData(parsedData);

                    clickStaffGroupForType(importedProfile.typeStaff);
                    loadRandomStaffDraft(importedProfile);

                    const draft = getCurrentDraftElement();
                    if (draft &&
                        draft.dataset.driverid === importedProfile.draftId &&
                        importedProfile.nationality &&
                        (!draft.dataset.countryId || !draft.dataset.staffNameLocale || !draft.dataset.facePath)) {
                        requestCountryLocaleUpdate(draft, importedProfile.nationality, draft.dataset.gender, importedProfile.typeStaff);
                    }
                } catch (error) {
                    alert("Invalid JSON file.");
                }
            };
            reader.readAsText(file);
        });
        input.click();
    });
}

if (exportStaffButton) {
    exportStaffButton.addEventListener("click", function () {
        const profile = document.querySelector("#StaffLists .clicked");
        if (!profile || !canExportStaffProfile(profile)) return;

        const data = {
            name: profile.dataset.name,
            typeStaff: profile.dataset.type,
            stats: profile.dataset.stats,
            marketability: profile.dataset.marketability,
            driverCode: profile.dataset.driverCode,
            driver_code: profile.dataset.driverCode,
            age: profile.dataset.age,
            retirement_age: profile.dataset.retirement,
            number: profile.dataset.number,
            driver_number: profile.dataset.number,
            wants1: profile.dataset.numWC,
            numWC: profile.dataset.numWC,
            superlicense: profile.dataset.superLicense,
            superLicense: profile.dataset.superLicense,
            isRetired: profile.dataset.isRetired,
            nationality: profile.dataset.nationality,
            gender: profile.dataset.gender,
            isGeneratedStaff: profile.dataset.isGeneratedStaff,
            countryId: profile.dataset.countryId,
            countryName: profile.dataset.countryName,
            staffNameLocale: profile.dataset.staffNameLocale,
            firstNameLocKey: profile.dataset.firstNameLocKey,
            lastNameLocKey: profile.dataset.lastNameLocKey,
            faceType: profile.dataset.faceType,
            faceIndex: profile.dataset.faceIndex,
            ageType: profile.dataset.ageType,
            facePath: profile.dataset.facePath,
            teamid: profile.dataset.teamid,
            raceFormula: profile.dataset.raceFormula,
            mentality0: profile.dataset.mentality0,
            mentality1: profile.dataset.mentality1,
            mentality2: profile.dataset.mentality2,
            globalMentality: profile.dataset.globalMentality
        };

        const json = JSON.stringify(data);
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${profile.dataset.name.replace(/\s+/g, "_")}_export.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });
}


function manage_order(state) {
    let elements = document.querySelectorAll('.normal-driver:not([data-is-draft="1"])');
    let array = Array.from(elements);

    // Crear un objeto para almacenar los padres originales
    let parents = {};
    array.forEach(elem => {
        parents[elem.dataset.driverid] = elem.parentNode; // Asumiendo que cada .normal-driver tiene un data-id único
    });

    let sortedArray = array.sort(function (a, b) {
        let ovrA = parseInt(a.children[1].innerText);
        let ovrB = parseInt(b.children[1].innerText);
        let teamA = parseInt(a.dataset.teamid);
        let teamB = parseInt(b.dataset.teamid);

        if (state == 0) {
            if (teamA === 0) return 1;
            if (teamB === 0) return -1;

            let indexA = teamOrder.indexOf(teamA);
            let indexB = teamOrder.indexOf(teamB);

            if (indexA !== indexB) {
                return indexA - indexB;
            }

            return ovrB - ovrA;
        } else if (state == 1) {
            return ovrB - ovrA;
        } else {
            return ovrA - ovrB;
        }
    });

    // Limpiar los contenedores
    document.querySelectorAll(".staff-list").forEach(function (elem) {
        if (elem.id === "placeholder") return;
        elem.innerHTML = "";
    });

    // Volver a colocar los elementos ordenados en sus padres originales
    sortedArray.forEach(function (elem) {
        let parent = parents[elem.dataset.driverid];
        parent.appendChild(elem);
    });
}



export function manage_stat_bar(element, value) {
    let container = element.parentNode.parentNode.parentNode
    let bar = container.querySelector(".one-stat-progress")
    let percentage = value + "%"
    bar.style.width = percentage
}


/**
 * Loads the stats into the input numbers
 * @param {div} div div of the staff that is about to be edited
 */
function load_stats(div) {
    const editNameButton = document.querySelector("#editNameButton");
    if (editNameButton?.classList.contains("editing") && div.dataset.isDraft !== "1") {
        editNameButton.click();
    }
    if (div.dataset.isDraft !== "1") {
        clickStaffGroupForType(div.dataset.type);
    }

    let statsArray = div.dataset.stats.split(" ").map(Number);

    let inputArray = document.querySelectorAll(".elegible")
    inputArray.forEach(function (input, index) {
        let value = statsArray[index]
        let label = input.parentNode.parentNode.querySelector("span.bold-font")
        input.value = value
        manage_stat_bar(input, value)
    });

    refreshStatsRadarFromInputs(div.dataset.name);

    let actualAge = document.querySelector(".actual-age")
    let retirementAge = document.querySelector(".actual-retirement")
    let numberHolder = document.querySelector(".number-holder")
    let numberWC = document.querySelector("#driverNumber1")
    let codeInput = document.querySelector("#driverCode")
    codeInput.innerText = div.dataset.driverCode
    oldNum = div.dataset.number
    actualAge.innerText = div.dataset.age
    retirementAge.innerText = div.dataset.retirement
    numberHolder.innerText = div.dataset.number
    if (div.dataset.numWC === "0") {
        numberWC.checked = false
    }
    else {
        numberWC.checked = true
    }
    if (div.dataset.superLicense === "1") {
        document.querySelector("#superLicense").checked = true
    }
    else {
        document.querySelector("#superLicense").checked = false
    }
    if (div.dataset.isRetired === "1") {
        document.querySelector("#retiredInput").checked = true
    }
    else {
        document.querySelector("#retiredInput").checked = false
    }
    if (div.dataset.mentality0) {
        for (let i = 0; i < 3; i++) {
            let mentality = div.dataset["mentality" + i]
            let indicator = document.getElementById("mentality" + i)
            indicator.parentNode.parentNode.classList.remove("d-none")
            indicator.dataset.value = mentality
            let inverted_value = 5 - mentality
            let levels = indicator.querySelectorAll('.mentality-level');
            let mentality_class = mentality_dict[mentality]
            for (let j = 0; j < 5; j++) {
                levels[j].className = "mentality-level"
                if (j <= inverted_value - 1) {
                    levels[j].classList.add(mentality_class)
                }
            }
            let nameEmoji = indicator.parentNode.parentNode.querySelector(".mentality-and-emoji")
            nameEmoji.innerText = capitalizeFirstLetter(mentality_class)
            nameEmoji.className = "mentality-and-emoji"
            nameEmoji.classList.add(mentality_class)
        }
    }
    else {
        for (let i = 0; i < 3; i++) {
            let indicator = document.getElementById("mentality" + i)
            indicator.parentNode.parentNode.classList.add("d-none")
        }
    }
    if (div.dataset.marketability) {
        document.querySelector("#marketability").classList.remove("d-none")
        document.getElementById("marketabilityInput").value = div.dataset.marketability
        document.getElementById("marketabilityBar").style.width = div.dataset.marketability + "%"
    }
    else {
        document.querySelector("#marketability").classList.add("d-none")
    }
    if (div.dataset.nationality) {
        document.querySelector(".driver-info-driver-flag").src = getFlagUrl(div.dataset.nationality)
        document.querySelector(".flag-text").textContent = inverted_countries_abreviations[div.dataset.nationality] || div.dataset.nationality
    }
    const teamId = Number(div.dataset.teamid);
    const logoImg = document.querySelector(".driver-info-team-logo-img");
    const logoMasked = document.querySelector(".driver-info-team-logo-masked");
    const logo = logos_disc[teamId];
    const generatedFacePreviewButton = getGeneratedFacePreviewButton();
    const generatedFacePreview = generatedFacePreviewButton?.querySelector("img");

    if (!logoImg || !logoMasked || !teamId || !logo) {
        logoImg?.classList.add("d-none");
        logoMasked?.classList.add("d-none");
    }
    else if (teamId === 2 && !getCustomTeamLogo(teamId)) {
        logoImg.classList.add("d-none");
        logoMasked.classList.remove("d-none");
    }
    else {
        logoMasked.classList.add("d-none");
        logoImg.classList.remove("d-none");
        logoImg.src = logo;
    }
    let teamName = combined_dict[div.dataset.teamid] || "Free Agent";
    document.querySelector(".team-text").textContent = teamName !== "Visa Cashapp RB" ? teamName : "VCARB";
    if (generatedFacePreviewButton && generatedFacePreview) {
        syncGeneratedFacePreview(div);
    }
    updateDraftControlVisibility(div);
}

function getGeneratedFacePreviewButton() {
    const flagAndTeam = document.querySelector(".flag-and-team");
    if (!flagAndTeam) return null;

    let previewButton = document.getElementById("generatedStaffFacePreviewButton");
    if (!previewButton) {
        previewButton = document.createElement("button");
        previewButton.type = "button";
        previewButton.id = "generatedStaffFacePreviewButton";
        previewButton.className = "generated-staff-face-button d-none";
        previewButton.setAttribute("aria-label", "Open generated staff face gallery");
        previewButton.innerHTML = '<img class="generated-staff-face-preview" alt="Generated staff face">';
        previewButton.addEventListener("click", openGeneratedStaffFaceGallery);
        flagAndTeam.appendChild(previewButton);
    }

    return previewButton;
}

async function openGeneratedStaffFaceGallery() {
    const previewButton = document.getElementById("generatedStaffFacePreviewButton");
    if (!previewButton || previewButton.classList.contains("d-none")) return;

    const modalParts = getGeneratedStaffFaceGalleryModal();
    if (!modalParts) return;
    const gender = previewButton.dataset.gender || "0";
    const faceType = previewButton.dataset.faceType || "0";
    const ageType = previewButton.dataset.ageType || "0";
    const selectedFacePath = previewButton.dataset.facePath || "";
    const personName = previewButton.dataset.personName || "Generated staff";
    const genderLabel = gender === "1" ? "Female" : "Male";
    const ageLabel = ageType === "0" ? "Driver" : "Staff";
    const requestId = ++generatedFaceGalleryRequest;

    modalParts.title.textContent = `${personName} Faces`;
    modalParts.subtitle.textContent = `${genderLabel} | FT${faceType} | ${ageLabel}`;
    modalParts.grid.replaceChildren();
    modalParts.status.textContent = "Loading faces...";
    modalParts.status.classList.remove("d-none");
    modalParts.modal.show();

    try {
        const response = await new Command("getStaffFaceGallery", {
            gender,
            faceType,
            ageType
        }).promiseExecute();

        if (requestId !== generatedFaceGalleryRequest) return;

        renderGeneratedStaffFaceGallery(
            modalParts.grid,
            response.content?.faces || [],
            selectedFacePath
        );
        modalParts.status.classList.add("d-none");
    }
    catch (error) {
        if (requestId !== generatedFaceGalleryRequest) return;
        modalParts.grid.replaceChildren();
        modalParts.status.textContent = "Failed to load face gallery.";
        modalParts.status.classList.remove("d-none");
    }
}

function renderGeneratedStaffFaceGallery(grid, faces, selectedFacePath) {
    if (faces.length === 0) {
        const emptyState = document.createElement("div");
        emptyState.className = "generated-face-gallery-empty";
        emptyState.textContent = "No faces available for this profile.";
        grid.replaceChildren(emptyState);
        return;
    }

    const fragment = document.createDocumentFragment();

    faces.forEach((face, index) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "generated-face-gallery-card";
        card.dataset.faceIndex = String(face.faceIndex);
        card.dataset.facePath = face.path;
        if (face.path === selectedFacePath) {
            card.classList.add("selected");
        }

        const image = document.createElement("img");
        image.src = face.path;
        image.alt = `Face ${index + 1}`;
        image.loading = "lazy";

        const caption = document.createElement("span");
        caption.className = "generated-face-gallery-caption";
        caption.textContent = `Face ${String(face.faceIndex + 1).padStart(3, "0")}`;

        card.append(image, caption);
        card.addEventListener("click", () => {
            const selectedProfile = document.querySelector(".clicked");
            if (!selectedProfile) return;

            applyProfileFaceData(selectedProfile, {
                faceIndex: face.faceIndex,
                facePath: face.path
            });

            grid.querySelectorAll(".generated-face-gallery-card").forEach((item) => {
                item.classList.toggle("selected", item === card);
            });
        });
        fragment.appendChild(card);
    });

    grid.replaceChildren(fragment);
}

function getGeneratedStaffFaceGalleryModal() {
    const modalElement = generatedStaffFaceGalleryModalEl;
    if (!modalElement) return null;

    return {
        modal: bootstrap.Modal.getInstance(modalElement) || new bootstrap.Modal(modalElement),
        title: modalElement.querySelector(".generated-face-gallery-title"),
        subtitle: modalElement.querySelector(".generated-face-gallery-subtitle"),
        status: modalElement.querySelector(".generated-face-gallery-status"),
        grid: modalElement.querySelector(".generated-face-gallery-grid")
    };
}

document.querySelectorAll(".bar-container .bi-chevron-right").forEach(function (elem) {
    elem.addEventListener("click", function () {
        let indicator = elem.parentNode.querySelector(".mentality-level-indicator")
        let value = parseInt(indicator.getAttribute('data-value')) - 1;
        if (value < 0) {
            value = 0
        }
        let inverted_value = 5 - value

        indicator.setAttribute('data-value', value);
        let levels = indicator.querySelectorAll('.mentality-level');
        let mentality_class = mentality_dict[value]
        for (let j = 0; j < 5; j++) {
            levels[j].className = "mentality-level"
            if (j <= inverted_value - 1) {
                levels[j].classList.add(mentality_class)
            }
        }
        let nameEmoji = elem.parentNode.parentNode.querySelector(".mentality-and-emoji")
        nameEmoji.innerText = capitalizeFirstLetter(mentality_class)
        nameEmoji.className = "mentality-and-emoji"
        nameEmoji.classList.add(mentality_class)
    })
})

document.querySelectorAll(".bar-container .bi-chevron-left").forEach(function (elem) {
    elem.addEventListener("click", function () {
        let indicator = elem.parentNode.querySelector(".mentality-level-indicator")
        let value = parseInt(indicator.getAttribute('data-value')) + 1;
        if (value > 4) {
            value = 4
        }
        let inverted_value = 5 - value
        indicator.setAttribute('data-value', value);
        let levels = indicator.querySelectorAll('.mentality-level');
        let mentality_class = mentality_dict[value]
        for (let j = 0; j < 5; j++) {
            levels[j].className = "mentality-level"
            if (j <= inverted_value - 1) {
                levels[j].classList.add(mentality_class)
            }
        }
        let nameEmoji = elem.parentNode.parentNode.querySelector(".mentality-and-emoji")
        nameEmoji.innerText = capitalizeFirstLetter(mentality_class)
        nameEmoji.className = "mentality-and-emoji"
        nameEmoji.classList.add(mentality_class)
    })
})

/**
 * Loads all the numbers into the number menu
 * @param {Object} nums all numbers array
 */
export function loadNumbers(nums) {
    numbersAvailable = nums;
}

attachHold(plusNumberBtn, numberSpan, +1, { min: 0, max: 99, });
attachHold(minusNumberBtn, numberSpan, -1, { min: 0, max: 99 });


document.querySelector("#editNameButton").addEventListener("click", function (e) {
    const btn = e.target;
    const nameSpan = document.getElementById("driverStatsTitle");
    const codeSpan = document.getElementById("driverCode");

    if (!btn.classList.contains("editing")) {
        // --- ENTRAMOS EN MODO EDICIÓN ---
        btn.className = "bi bi-check editing";

        // Guardar tamaños originales como dataset
        const nameRect = nameSpan.getBoundingClientRect();
        const codeRect = codeSpan.getBoundingClientRect();
        nameSpan.dataset.originalWidth = nameRect.width;
        nameSpan.dataset.originalHeight = nameRect.height;
        codeSpan.dataset.originalWidth = codeRect.width;
        codeSpan.dataset.originalHeight = codeRect.height;

        // Crear textareas
        const nameInput = document.createElement("textarea");
        const codeInput = document.createElement("textarea");

        // Asignar valores
        nameInput.value = nameSpan.innerText.trim();
        codeInput.value = codeSpan.innerText.trim();

        const newNameWidth = nameRect.width;
        const newCodeWidth = codeRect.width;

        // Asignar tamaño
        nameInput.style.width = newNameWidth + "px";
        nameInput.style.height = nameRect.height + "px";
        nameSpan.style.width = newNameWidth + "px";
        nameSpan.style.height = nameRect.height + "px";

        codeInput.style.width = newCodeWidth + "px";
        codeInput.style.height = codeRect.height + "px";
        codeSpan.style.width = newCodeWidth + "px";
        codeSpan.style.height = codeRect.height + "px";

        // Reemplazar contenido
        nameSpan.innerHTML = "";
        nameSpan.appendChild(nameInput);

        codeSpan.innerHTML = "";
        codeSpan.appendChild(codeInput);
    } 
    else {
        // --- GUARDAMOS CAMBIOS ---
        btn.className = "bi bi-pencil-fill";
        btn.classList.remove("editing");

        const nameInput = nameSpan.querySelector("textarea");
        const codeInput = codeSpan.querySelector("textarea");

        // Restaurar tamaño original
        nameSpan.style.width = "auto"
        nameSpan.style.height = "auto";
        codeSpan.style.width = "auto";
        codeSpan.style.height = "auto";

        // Restaurar texto
        if (nameSpan && nameInput) {
            nameSpan.innerText = nameInput.value.trim();
        }
        if (codeSpan && codeInput) {
            codeSpan.innerText = codeInput.value.trim();
        }

        // Limpiar los datasets
        delete nameSpan.dataset.originalWidth;
        delete nameSpan.dataset.originalHeight;
        delete codeSpan.dataset.originalWidth;
        delete codeSpan.dataset.originalHeight;
    }
});





function capitalizeFirstLetter(str) {
    if (!str) return str; // Manejo de cadena vacía
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}


/**
 * Generates the name title on the main panel of the edit stats
 * @param {div} html div from the staff selected
 * @returns the html necessary to put in the name with correct color
 */
function manage_stats_title(html) {
    let colorClass = ""
    if (html.dataset.teamid != 0) {
        colorClass = team_dict[html.dataset.teamid] + "font"
    }
    let spanName = document.createElement("span")
    let spanLastName = document.createElement("span")
    let name = "<span>" + html.children[0].children[0].innerText + " </span>" + "<span class='" + colorClass + "'>" + html.children[0].children[1].innerText + "</span>"

    //let name = html.substring(0,html.length - 2).trim();

    return name;

}

/**
 * Changes the input number that are taken into account to change stats 
 * @param {div} divID div that contains the correct input numbers  
 */
export function change_elegibles(divID) {
    document.querySelectorAll(".elegible").forEach(function (elem) {
        elem.classList.remove("elegible")

    })
    let divStats = document.getElementById(divID)
    divStats.querySelectorAll(".custom-input-number").forEach(function (elem) {
        elem.classList.add("elegible")
    })
    if (divID === "driverStats") {
        document.getElementById("growthInput").classList.add("elegible")
        document.getElementById("agressionInput").classList.add("elegible")

    }
    document.querySelectorAll(".main-panel-stats").forEach(function (elem) {
        elem.className = "main-panel-stats d-none"
    })
    divStats.classList.remove("d-none")

}

function cssVar(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
}


function getStatsGraphCanvas() {
    const wrap = document.querySelector('.stats-graph');
    let canvas = wrap.querySelector('canvas');
    if (!canvas) {
        canvas = document.createElement('canvas');
        canvas.id = 'statsRadar';
        wrap.innerHTML = '';         // por si acaso
        wrap.appendChild(canvas);
    }
    return canvas.getContext('2d');
}

function getThemeColor(fallback = '#4DA3FF') {
    // intenta leer de CSS variables; ajusta nombres si ya las tienes
    const root = getComputedStyle(document.documentElement);
    const c = root.getPropertyValue('--accent')?.trim()
        || root.getPropertyValue('--primary')?.trim()
        || fallback;
    return c;
}

function rgbaFromHex(hex, alpha) {
    // admite #RGB o #RRGGBB
    let h = hex.replace('#', '');
    if (h.length === 3) h = h.split('').map(x => x + x).join('');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function createStatsRadarChart(labels) {
    const ctx = getStatsGraphCanvas();

    if (statsRadarChart) {
        statsRadarChart.destroy();
        statsRadarChart = null;
    }

    const labelColor = cssVar('--text-general', '#e8eaed');
    const primaryColor = cssVar('--new-primary', '#c89efc');
    const secondaryColor = cssVar('--new-secondary', '#9efcc8');


    statsRadarChart = new Chart(ctx, {
        type: 'radar',
        data: {
            labels,
            datasets: [{
                label: 'Stats',
                data: [],
                borderColor: primaryColor,
                backgroundColor: `${primaryColor}40`,
                borderWidth: 2,
                pointRadius: 2,
                pointHoverRadius: 4,
                pointBackgroundColor: primaryColor
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
            },
            plugins: {
                legend: { display: false },
                datalabels: { display: false },
                tooltip: {
                    enabled: true,
                    backgroundColor: 'rgba(0, 0, 0, 0.8)',
                    titleFont: {
                        family: 'Formula1Bold',
                        size: 13
                    },
                    bodyFont: {
                        family: 'Formula1',
                        size: 12
                    },
                    callbacks: {
                        // Mostrar el nombre completo de la stat
                        title: function (tooltipItems) {
                            const index = tooltipItems[0].dataIndex;
                            // Recupera el nombre completo desde tu array original
                            // (debes tenerlo guardado globalmente o en chart.config._fullLabels)
                            const fullLabel = statsRadarChart?.config?._fullLabels?.[index];
                            return fullLabel || tooltipItems[0].label;
                        },
                        // Línea del dataset
                        label: function (context) {
                            const datasetLabel = context.dataset.label || '';
                            const value = context.formattedValue;
                            return `${datasetLabel}: ${value}`;
                        }
                    }
                }
            },
            scales: {
                r: {
                    min: 0,
                    max: 100,
                    ticks: { display: false, showLabelBackdrop: false, stepSize: 50 },
                    grid: { color: 'rgba(128,128,128,0.25)' },
                    angleLines: { color: 'rgba(128,128,128,0.25)' },
                    pointLabels: {
                        color: labelColor,
                        font: { family: 'Formula1Bold' }
                    }
                }
            },
            layout: {
                padding: { top: 8, bottom: 16, left: -20, right: -20 }
            },
            elements: {
                point: {
                    radius: 2,
                    hoverRadius: 4,
                    hitRadius: 12
                },
                line: { tension: 0 }
            }
        }
    });
}

function removeDatasetFromStatsRadarData(index) {
    if (!statsRadarChart) return;
    if (index < 0 || index >= statsRadarChart.data.datasets.length) return;
    statsRadarChart.data.datasets.splice(index, 1);
    recalculateRadarScale();
    statsRadarChart.update();
}

function updateStatsRadarData(values, index = 0, color, name) {
    if (!statsRadarChart) return;
    statsRadarChart.data.datasets[index].data = values;
    if (color) {
        statsRadarChart.data.datasets[index].borderColor = color;
        statsRadarChart.data.datasets[index].backgroundColor = rgbaFromHex(color, 0.25);
    }
    if (name) {
        statsRadarChart.data.datasets[index].label = name;
    }
    recalculateRadarScale();
    statsRadarChart.update();
}

function addDatasetToStatsRadarData(values, color, name) {
    if (!statsRadarChart) return;
    statsRadarChart.data.datasets.push({
        label: name || `Stats ${statsRadarChart.data.datasets.length + 1}`,
        data: values,
        borderColor: color,
        backgroundColor: rgbaFromHex(color, 0.25),
        borderWidth: 2,
        pointRadius: 2,
        pointHoverRadius: 4,
        pointBackgroundColor: color
    });
    recalculateRadarScale();
    statsRadarChart.update();
}

function recalculateRadarScale() {
    if (!statsRadarChart) return;

    // 1️⃣ Obtenemos todos los valores de todos los datasets
    const allValues = statsRadarChart.data.datasets.flatMap(ds => ds.data);

    // 2️⃣ Calculamos el mínimo y máximo reales
    const minVal = Math.min(...allValues);
    const maxVal = Math.max(...allValues);

    // 3️⃣ Creamos un margen dinámico (por ejemplo, 20 por debajo y 5 por encima)
    const lowerMargin = 15;
    const upperMargin = 5;

    // 4️⃣ Ajustamos la escala del radar chart
    statsRadarChart.options.scales.r.min = Math.max(0, minVal - lowerMargin);
    statsRadarChart.options.scales.r.max = Math.min(100, maxVal + upperMargin);
}

function toggleComparisonMode() {
    isComparisonModeActive = !isComparisonModeActive;
    const editStatsPanel = document.getElementById('editStatsPanel');
    const header = document.querySelector('.upper-section-stats');
    const selectedProfile = document.querySelector(".normal-driver.clicked:not(.comparing-driver)") || document.querySelector(".clicked");

    if (isComparisonModeActive) {
        compareButton.querySelector("span").textContent = 'Cancel';
        compareButton.classList.add('active');
        editStatsPanel.classList.add('comparison-active');
        header.classList.add('comparison-active');
        document.querySelectorAll(".mentality-and-emoji").forEach(indicator => {
            indicator.classList.add("d-none");
        });

        const clickedDriver = document.querySelector('.normal-driver.clicked');
        if (clickedDriver) {
            firstDriverStats = clickedDriver.dataset.stats;
            let nameDiv = clickedDriver.children[0];
            let comparingTag = document.createElement("span");
            let teamClass = team_dict[clickedDriver.dataset.teamid];
            comparingTag.className = `comparing-tag ${teamClass}`;
            comparingTag.textContent = "Comparing";
            nameDiv.appendChild(comparingTag);
        } else {
            // Handle case where no driver is selected, maybe disable the button?
            console.warn("No driver selected for comparison.");
            // possibly exit comparison mode if no driver is selected to start with
            isComparisonModeActive = false;
            compareButton.querySelector("span").textContent = 'Compare';
            editStatsPanel.classList.remove('comparison-active');
            header.classList.remove('comparison-active');
        }


    } else {
        //remove all comparison tags
        document.querySelectorAll('.normal-driver .comparing-tag').forEach(tag => tag.remove());
        //remove comparing-driver class
        let comparingDriver = document.querySelector('.comparing-driver');
        if (comparingDriver) {
            comparingDriver.classList.remove('comparing-driver', 'clicked');
        }
        compareButton.classList.remove('active');
        compareButton.querySelector("span").textContent = 'Compare';
        editStatsPanel.classList.remove('comparison-active');
        header.classList.remove('comparison-active');
        firstDriverStats = null;
        secondDriverStats = null;
        resetComparisonUI();
        removeDatasetFromStatsRadarData(1);

        document.querySelectorAll(".mentality-and-emoji").forEach(indicator => {
            indicator.classList.remove("d-none");
        });

        document.querySelectorAll(".shorten-ret").forEach(elem => {
            elem.innerText = "Retirement"
        });

        // Remove cloned elements
        const clonedInfo = document.querySelector('.name-and-info.cloned');
        if (clonedInfo) clonedInfo.remove();
        const clonedOvr = document.querySelector('.special-overall.cloned');
        if (clonedOvr) clonedOvr.remove();
        document.querySelectorAll('.cloned-separator').forEach(separator => separator.remove());
        const clonedAgeDetails = document.querySelector('#ageDetails.cloned');
        if (clonedAgeDetails) clonedAgeDetails.remove();

        document.querySelectorAll(".hidable-separator").forEach(separator => {
            separator.classList.remove("d-none");
        });
    }

    updateDraftControlVisibility(selectedProfile);
    syncGeneratedFacePreview(document.querySelector(".normal-driver.clicked:not(.comparing-driver)") || document.querySelector(".clicked"));
}

if (compareButton) {
    compareButton.addEventListener('click', toggleComparisonMode);
}

function resetComparisonUI() {
    // Restore UI to single-driver view
    const statPanels = document.querySelectorAll('.one-stat-panel:has(.elegible)');
    statPanels.forEach(panel => {
        const barContainer = panel.querySelector('.bar-container');
        if (barContainer) barContainer.classList.remove('comparing');

        //reset bar colors
        const actualBar = panel.querySelector('.one-stat-progress');
        if (actualBar) actualBar.style.backgroundColor = '';

        const input = panel.querySelector('input.custom-input-number');
        if (input) {
            input.removeAttribute('readonly');
            input.classList.remove('comparing-tag');
            // Also remove any team color classes that might have been added
            for (const key in team_dict) {
                if (team_dict.hasOwnProperty(key)) {
                    input.classList.remove(team_dict[key]);
                }
            }
        }

        const comparisonBar = panel.querySelector('.comparison-bar');
        if (comparisonBar) comparisonBar.remove();

        const comparisonValue = panel.querySelector('.comparison-stat-value');
        if (comparisonValue) comparisonValue.remove();

        const plusButton = panel.querySelector('.bi-plus');
        const minusButton = panel.querySelector('.bi-dash');
        if (plusButton) plusButton.style.display = '';
        if (minusButton) minusButton.style.display = '';

        const header = document.querySelector('.upper-section-stats');
        // header.querySelector("#ageDetails").classList.remove("d-none");
        header.querySelector("#numberDetails").classList.remove("d-none");
        header.querySelector("#availabilityDetails").classList.remove("d-none");
    });

    // Reset Marketability
    const marketabilityPanel = document.getElementById('marketability');
    if (marketabilityPanel) {
        const barContainer = marketabilityPanel.querySelector('.bar-container');
        if (barContainer) barContainer.classList.remove('comparing');

        const actualBar = marketabilityPanel.querySelector('.one-stat-progress');
        if (actualBar) actualBar.style.backgroundColor = '';

        const comparisonBar = marketabilityPanel.querySelector('.comparison-bar');
        if (comparisonBar) comparisonBar.remove();

        const comparisonValue = marketabilityPanel.querySelector('.comparison-stat-value');
        if (comparisonValue) comparisonValue.remove();

        const plusButton = marketabilityPanel.querySelector('.bi-plus');
        const minusButton = marketabilityPanel.querySelector('.bi-dash');
        if (plusButton) plusButton.style.display = '';
        if (minusButton) minusButton.style.display = '';

        const comparisonValueInput = marketabilityPanel.querySelector('.custom-input-number');
        if (comparisonValueInput){
            comparisonValueInput.removeAttribute('readonly');
            comparisonValueInput.className = "custom-input-number elegible";
        } 
    }

    // Reset Mentality
    for (let i = 0; i < 3; i++) {
        const mentalityPanel = document.getElementById(`mentality${i}`).parentNode.parentNode;
        if (mentalityPanel) {
            const comparisonBar = mentalityPanel.querySelector('.comparison-bar');
            if (comparisonBar) comparisonBar.remove();

            const buttons = mentalityPanel.querySelectorAll('.bi-chevron-left, .bi-chevron-right');
            buttons.forEach(btn => btn.style.display = '');
        }
    }
}

function updateComparisonUI() {
    if (!firstDriverStats || !secondDriverStats) return;

    //get team ids from both drivers
    const teamId1 = document.querySelector('.normal-driver.clicked:not(.comparing-driver)').dataset.teamid;
    const teamId2 = document.querySelector('.normal-driver.clicked.comparing-driver').dataset.teamid;
    let secondColorSuffix = teamId1 === teamId2 ? '1' : '0';
    let color2 = cssVar(`--new-secondary`)

    const stats1 = firstDriverStats.split(' ').map(Number);
    const stats2 = secondDriverStats.split(' ').map(Number);

    const statPanels = document.querySelectorAll('.one-stat-panel:has(.elegible)');

    statPanels.forEach((panel, index) => {
        if (index < stats1.length) {
            // Remove previous comparison elements if they exist
            const existingComparisonBar = panel.querySelector('.comparison-stat-progress');
            if (existingComparisonBar) existingComparisonBar.parentElement.remove();

            const existingComparisonValue = panel.querySelector('.comparison-stat-value');
            if (existingComparisonValue) existingComparisonValue.remove();

            // Create and append the second stat bar
            const barContainer = panel.querySelector('.bar-container');
            barContainer.classList.add('comparing');
            let actualBar = barContainer.querySelector('.one-stat-progress');
            const comparisonStatBarContainer = document.createElement('div');
            comparisonStatBarContainer.className = 'one-stat-bar comparison-bar';
            const comparisonProgressBar = document.createElement('div');
            comparisonProgressBar.className = 'one-stat-progress comparison-stat-progress';
            comparisonProgressBar.style.width = `${stats2[index]}%`;
            comparisonProgressBar.style.backgroundColor = color2;
            comparisonStatBarContainer.append(comparisonProgressBar);
            barContainer.appendChild(comparisonStatBarContainer);

            // Create and append the second stat value
            const statNumberDiv = panel.querySelector('.stat-number');
            const comparisonValueInput = document.createElement('input');
            //make the input non-editable
            comparisonValueInput.setAttribute('readonly', 'readonly');
            comparisonValueInput.className = 'custom-input-number comparison-stat-value';
            comparisonValueInput.value = stats2[index];


            const existingValueInput = statNumberDiv.querySelector('input.custom-input-number:not(.comparison-stat-value)');
            existingValueInput.setAttribute('readonly', 'readonly');
            if (stats2[index] > stats1[index]) {
                comparisonValueInput.classList.add(`comparing-tag`, `secondary`);
                existingValueInput.classList.remove("comparing-tag", "primary");
            } else if (stats2[index] < stats1[index]) {
                if (existingValueInput) existingValueInput.classList.add(`comparing-tag`, `primary`);
                comparisonValueInput.classList.remove("comparing-tag", "secondary");
            }
            statNumberDiv.appendChild(comparisonValueInput);


            // Hide plus/minus buttons
            const plusButton = statNumberDiv.querySelector('.bi-plus');
            const minusButton = statNumberDiv.querySelector('.bi-dash');
            if (plusButton) plusButton.style.display = 'none';
            if (minusButton) minusButton.style.display = 'none';
        }
    });

    // Update Marketability
    const marketabilityPanel = document.getElementById('marketability');
    if (marketabilityPanel) {
        const driver1 = document.querySelector('.normal-driver.clicked:not(.comparing-driver)');
        const driver2 = document.querySelector('.normal-driver.clicked.comparing-driver');

        if (driver1.dataset.marketability && driver2.dataset.marketability) {
            const marketability1 = driver1.dataset.marketability;
            const marketability2 = driver2.dataset.marketability;

            //remove previous comparison elements if they exist
            const existingComparisonBar = marketabilityPanel.querySelector('.comparison-stat-progress');
            if (existingComparisonBar) existingComparisonBar.parentElement.remove();

            const existingComparisonValue = marketabilityPanel.querySelector('.comparison-stat-value');
            if (existingComparisonValue) existingComparisonValue.remove();

            const barContainer = marketabilityPanel.querySelector('.bar-container');
            barContainer.classList.add('comparing');

            let actualBar = barContainer.querySelector('.one-stat-progress');

            //remove plus/minus buttons
            const plusButton = marketabilityPanel.querySelector('.bi-plus');
            const minusButton = marketabilityPanel.querySelector('.bi-dash');
            if (plusButton) plusButton.style.display = 'none';
            if (minusButton) minusButton.style.display = 'none';

            const comparisonStatBarContainer = document.createElement('div');
            comparisonStatBarContainer.className = 'one-stat-bar comparison-bar';
            const comparisonProgressBar = document.createElement('div');
            comparisonProgressBar.className = 'one-stat-progress comparison-stat-progress';
            comparisonProgressBar.style.width = `${marketability2}%`;
            comparisonProgressBar.style.backgroundColor = color2;
            comparisonStatBarContainer.append(comparisonProgressBar);
            barContainer.appendChild(comparisonStatBarContainer);

            const statNumberDiv = marketabilityPanel.querySelector('.stat-number');
            const comparisonValueInput = document.createElement('input');
            comparisonValueInput.setAttribute('readonly', 'readonly');
            comparisonValueInput.className = 'custom-input-number comparison-stat-value';
            comparisonValueInput.value = marketability2;

            const existingValueInput = statNumberDiv.querySelector('input.custom-input-number:not(.comparison-stat-value)');
            existingValueInput.setAttribute('readonly', 'readonly');
            if (parseInt(marketability2) > parseInt(marketability1)) {
                comparisonValueInput.classList.add(`comparing-tag`, `secondary`);
                existingValueInput.classList.remove("comparing-tag", "primary");
            } else if (parseInt(marketability2) < parseInt(marketability1)) {
                comparisonValueInput.classList.remove("comparing-tag", "secondary");
                existingValueInput.classList.add("comparing-tag", "primary");
            }

            statNumberDiv.appendChild(comparisonValueInput);
        }
    }

    // Update Radar Chart
    const values1 = stats1.slice(0, 9);
    const values2 = stats2.slice(0, 9);

    //update the first dataset with the first driver color
    if (statsRadarChart) {
        updateStatsRadarData(values1, 0, cssVar(`--new-primary`));
    }

    // Update Mentality
    const driver1 = document.querySelector('.normal-driver.clicked:not(.comparing-driver)');
    const driver2 = document.querySelector('.normal-driver.clicked.comparing-driver');

    //add the second dataset with the second driver color
    if (statsRadarChart) {
        let secondaryColor = color2;
        if (statsRadarChart.data.datasets.length < 2) {
            addDatasetToStatsRadarData(values2, secondaryColor, driver2.dataset.name.split(' ').pop());
        } else {
            updateStatsRadarData(values2, 1, secondaryColor, driver2.dataset.name.split(' ').pop());
        }
    }




    for (let i = 0; i < 3; i++) {
        if (driver1.dataset[`mentality${i}`] && driver2.dataset[`mentality${i}`]) {
            const mentality1 = driver1.dataset[`mentality${i}`];
            const mentality2 = driver2.dataset[`mentality${i}`];

            //remove previous comparison bar if exists
            const existingComparisonBar = document.getElementById(`mentality${i}`).parentNode.parentNode.querySelector('.comparison-bar');
            if (existingComparisonBar) existingComparisonBar.remove();

            const mentalityPanel = document.getElementById(`mentality${i}`).parentNode.parentNode;
            const barContainer = mentalityPanel.querySelector('.bar-container');

            // Hide buttons
            const buttons = mentalityPanel.querySelectorAll('.bi-chevron-left, .bi-chevron-right');
            buttons.forEach(btn => btn.style.display = 'none');

            // Create and prepend the second mentality bar
            const comparisonBar = document.createElement('div');
            comparisonBar.className = 'mentality-level-indicator comparison-bar';
            for (let j = 0; j < 5; j++) {
                const level = document.createElement('div');
                level.className = 'mentality-level';
                if (j <= 4 - mentality2) {
                    level.classList.add(mentality_dict[mentality2]);
                }
                comparisonBar.appendChild(level);
            }
            barContainer.prepend(comparisonBar);
        }
    }

    // Redesign Header
    const header = document.querySelector('.upper-section-stats');
    const originalInfo = header.querySelector('.name-and-info');
    const originalOvr = header.querySelector('.special-overall');
    const originalAgeDetails = header.querySelector('#ageDetails');

    // Clone and populate driver 2 info
    let clonedInfo = header.querySelector('.name-and-info.cloned');
    if (!clonedInfo) {
        clonedInfo = originalInfo.cloneNode(true);
        clonedInfo.classList.add('cloned');
        // header.querySelector("#ageDetails").classList.add("d-none");
        header.querySelector("#numberDetails").classList.add("d-none");
        header.querySelector("#availabilityDetails").classList.add("d-none");
        header.appendChild(clonedInfo);
    }
    document.querySelectorAll(".hidable-separator").forEach(separator => {
        separator.classList.add("d-none");
    });
    //put second driver name
    clonedInfo.querySelector("#driverStatsTitle").innerText = `${driver2.dataset.name}`;
    clonedInfo.querySelector("#driverCode").innerText = `${driver2.dataset.driverCode}`;
    clonedInfo.querySelector('.driver-info-driver-flag').src = getFlagUrl(driver2.dataset.nationality);
    clonedInfo.querySelector('.flag-text').textContent = inverted_countries_abreviations[driver2.dataset.nationality] || driver2.dataset.nationality;
    const driver2TeamId = Number(driver2.dataset.teamid);
    const clonedLogoImg = clonedInfo.querySelector('.driver-info-team-logo-img');
    const clonedLogoMasked = clonedInfo.querySelector('.driver-info-team-logo-masked');
    const logo2 = logos_disc[driver2TeamId] || logos_disc[0];

    if (!clonedLogoImg || !clonedLogoMasked || !driver2TeamId || !logo2) {
        clonedLogoImg?.classList.add("d-none");
        clonedLogoMasked?.classList.add("d-none");
    }
    else if (driver2TeamId === 2 && !getCustomTeamLogo(driver2TeamId)) {
        clonedLogoImg.classList.add("d-none");
        clonedLogoMasked.classList.remove("d-none");
    }
    else {
        clonedLogoMasked.classList.add("d-none");
        clonedLogoImg.classList.remove("d-none");
        clonedLogoImg.src = logo2;
    }
    let teamName = combined_dict[driver2.dataset.teamid] || "Free Agent";
    clonedInfo.querySelector('.team-text').textContent = teamName !== "Visa Cashapp RB" ? teamName : "VCARB";

    // Clone and populate driver 2 overall
    let clonedOvr = header.querySelector('.special-overall.cloned');
    if (!clonedOvr) {
        clonedOvr = originalOvr.cloneNode(true);
        clonedOvr.classList.add('cloned');
        header.insertBefore(clonedOvr, clonedInfo);
        const separator = document.createElement('div');
        separator.className = 'stats-header-separator cloned-separator';
        header.insertBefore(separator, clonedInfo);
    }
    if (clonedOvr) clonedOvr.querySelector(".overall-holder").innerText = calculateOverall(driver2.dataset.stats, "driver");


    let clonedAgeDetails = header.querySelector('#ageDetails.cloned');
    if (originalAgeDetails && !clonedAgeDetails) {
        clonedAgeDetails = originalAgeDetails.cloneNode(true);
        clonedAgeDetails.classList.add('cloned');
        header.insertBefore(clonedAgeDetails, clonedInfo);
        const separator = document.createElement('div');
        separator.className = 'stats-header-separator cloned-separator';
        header.insertBefore(separator, clonedInfo);

        document.querySelectorAll(".shorten-ret").forEach(elem => {
            elem.innerText = "Ret"
        });
    }
    if (clonedAgeDetails) {
        clonedAgeDetails.querySelector('.actual-age').innerText = driver2.dataset.age;
        clonedAgeDetails.querySelector('.actual-retirement').innerText = driver2.dataset.retirement;
    }
}
