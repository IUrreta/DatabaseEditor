// Settings > Editor > "Customize your grid": one editor for every team.
// Pick a team, then a preset (when the team has them) or "Custom" (name, logo, colours),
// and on F1 Manager 24 whether the in-game minimap uses the editor colour.
// Nothing is applied until the settings modal is saved (see applyConfigFromEditorUI).
import {
    EDITOR_TEAMS, CUSTOM_STYLE, CUSTOM_TEAM_ID, styleDisplayName, styleLogo, presetColors, toHexColor,
    readLogoFile, getEditorTeam
} from "./teamCustomization.js";
import { combined_dict } from "./config";

const el = (id) => document.getElementById(id);

// id -> { style, custom: { name, primary, secondary, logo }, minimap }
let state = {};
let selectedTeamId = 1;
let minimapSupported = false;
let customTeam = null; // the game's own custom team (id 32), when the save has one

function teamsInEditor() {
    const list = EDITOR_TEAMS.map((t) => ({ ...t }));
    if (customTeam) {
        list.push({ id: CUSTOM_TEAM_ID, key: "custom", css: "custom-team", label: customTeam.name, presets: [], isGameCustom: true });
    }
    return list;
}

function teamInfo(id) {
    return teamsInEditor().find((t) => t.id === Number(id));
}

/**
 * Fills the editor from the save config.
 * opts: { logos: { teamId: dataUrl }, minimapSupported, customTeam: { name, primary, secondary, logo } | null }
 */
export function loadTeamEditor(config, opts = {}) {
    minimapSupported = !!opts.minimapSupported;
    customTeam = opts.customTeam || null;
    const teams = config?.teams || {};
    const styles = config?.teamStyles || {};
    const minimap = config?.minimap || {};
    state = {};
    for (const team of EDITOR_TEAMS) {
        const savedStyle = teams[team.key];
        const style = savedStyle === CUSTOM_STYLE || team.presets.includes(savedStyle) ? savedStyle : (team.presets[0] || team.key);
        const custom = styles[team.id] || {};
        const logo = opts.logos?.[team.id] || null;
        state[team.id] = {
            style,
            custom: {
                name: custom.name || "",
                primary: custom.primary || "",
                secondary: custom.secondary || "",
                logo: logo || null,
            },
            minimap: Number(minimap[team.id]) === 1,
        };
    }
    if (customTeam) {
        state[CUSTOM_TEAM_ID] = {
            style: CUSTOM_STYLE,
            custom: { name: customTeam.name, primary: customTeam.primary, secondary: customTeam.secondary, logo: customTeam.logo || null },
            minimap: false,
        };
    }
    if (!teamInfo(selectedTeamId)) selectedTeamId = 1;
    render();
}

/** What the editor holds now, for saving. */
export function collectTeamEditor() {
    const teams = {};
    const teamStyles = {};
    const minimap = {};
    const logos = {};
    for (const team of EDITOR_TEAMS) {
        const s = state[team.id];
        if (!s) continue;
        teams[team.key] = s.style;
        if (s.style === CUSTOM_STYLE || s.custom.name || s.custom.primary) {
            const fallback = presetColors(team, team.presets[0] || team.key);
            teamStyles[team.id] = {
                name: (s.custom.name || team.label).trim(),
                primary: s.custom.primary || fallback.primary,
                secondary: s.custom.secondary || fallback.secondary,
            };
        }
        minimap[team.id] = minimapSupported && s.minimap ? 1 : 0;
        logos[team.id] = s.custom.logo || null;
    }
    const custom = state[CUSTOM_TEAM_ID];
    return {
        teams,
        teamStyles,
        minimap,
        logos,
        minimapSupported,
        customTeam: custom ? { primary: custom.custom.primary, secondary: custom.custom.secondary, logo: custom.custom.logo } : null,
    };
}

// ------------------------------------------------------------------ rendering

// logoSrc === false: no logo box at all (the "Custom" choice has no icon)
function optionContent(logoSrc, text) {
    const frag = document.createDocumentFragment();
    if (logoSrc !== false) {
        const logoBox = document.createElement("span");
        logoBox.className = "team-editor-logo-box";
        if (logoSrc) {
            const img = document.createElement("img");
            img.src = logoSrc;
            img.alt = "";
            logoBox.appendChild(img);
        }
        frag.appendChild(logoBox);
    }
    const label = document.createElement("span");
    label.textContent = text.toUpperCase();
    frag.appendChild(label);
    return frag;
}

function teamOptionLogo(team) {
    const s = state[team.id];
    if (team.isGameCustom) return s?.custom.logo || null;
    return styleLogo(team, s.style, s.custom);
}

function teamOptionName(team) {
    const s = state[team.id];
    if (team.isGameCustom) return team.label;
    return styleDisplayName(team, s.style, s.custom);
}

function render() {
    const team = teamInfo(selectedTeamId);
    const s = state[selectedTeamId];
    if (!team || !s) return;

    // Team dropdown
    const teamButton = el("teamEditorTeamButton");
    teamButton.dataset.value = String(team.id);
    const teamLabel = teamButton.querySelector(".dropdown-label");
    teamLabel.replaceChildren(optionContent(teamOptionLogo(team), teamOptionName(team)));
    const teamMenu = el("teamEditorTeamMenu");
    teamMenu.replaceChildren();
    for (const t of teamsInEditor()) {
        const a = document.createElement("a");
        a.className = "redesigned-dropdown-item bold-font team-editor-option";
        a.dataset.value = String(t.id);
        a.appendChild(optionContent(teamOptionLogo(t), teamOptionName(t)));
        a.addEventListener("click", () => {
            selectedTeamId = t.id;
            render();
        });
        teamMenu.appendChild(a);
    }

    // Appearance dropdown: presets + Custom
    const styleButton = el("teamEditorStyleButton");
    const styles = team.isGameCustom ? [CUSTOM_STYLE] : [...(team.presets.length ? team.presets : [team.key]), CUSTOM_STYLE];
    styleButton.dataset.value = s.style;
    styleButton.querySelector(".dropdown-label").replaceChildren(
        s.style === CUSTOM_STYLE ? optionContent(false, "Custom") : optionContent(styleLogo(team, s.style), styleDisplayName(team, s.style))
    );
    styleButton.disabled = styles.length === 1;
    const styleMenu = el("teamEditorStyleMenu");
    styleMenu.replaceChildren();
    for (const style of styles) {
        const a = document.createElement("a");
        a.className = "redesigned-dropdown-item bold-font team-editor-option";
        a.dataset.value = style;
        a.appendChild(style === CUSTOM_STYLE
            ? optionContent(null, "Custom") // empty logo box: keeps the text aligned with the presets
            : optionContent(styleLogo(team, style), styleDisplayName(team, style)));
        a.addEventListener("click", () => selectStyle(style));
        styleMenu.appendChild(a);
    }

    // Custom fields
    const isCustom = s.style === CUSTOM_STYLE;
    el("teamEditorCustom").classList.toggle("d-none", !isCustom);
    if (isCustom) {
        const nameField = el("teamEditorName");
        nameField.value = team.isGameCustom ? team.label : (s.custom.name || "");
        nameField.disabled = !!team.isGameCustom;
        nameField.title = team.isGameCustom ? "Your custom team's name comes from the game" : "";
        nameField.placeholder = team.label;
        const preview = el("teamEditorLogoPreview");
        const previewSrc = s.custom.logo || (team.isGameCustom ? "" : styleLogo(team, team.presets[0] || team.key));
        preview.classList.toggle("d-none", !previewSrc);
        if (previewSrc) preview.src = previewSrc;
        el("teamEditorLogoButton").classList.toggle("empty", !previewSrc);
        el("teamEditorLogoReset").classList.toggle("d-none", !s.custom.logo);
        setColorInputs("Primary", s.custom.primary);
        setColorInputs("Secondary", s.custom.secondary);
    }

    // Minimap (F1 Manager 24 only, not for the game's own custom team)
    const showMinimap = minimapSupported && !team.isGameCustom;
    el("teamEditorMinimapRow").classList.toggle("d-none", !showMinimap);
    el("teamEditorMinimap").checked = !!s.minimap;
}

function setColorInputs(which, value) {
    const hex = toHexColor(value || "#ffffff");
    el(`teamEditor${which}`).value = hex;
    el(`teamEditor${which}Text`).value = hex.toUpperCase();
}

function selectStyle(style) {
    const team = teamInfo(selectedTeamId);
    const s = state[selectedTeamId];
    if (style === CUSTOM_STYLE && s.style !== CUSTOM_STYLE && !team.isGameCustom) {
        // Start from what the team looks like now, so editing one detail keeps the rest
        const colors = presetColors(team, s.style);
        if (!s.custom.name) s.custom.name = styleDisplayName(team, s.style);
        if (!s.custom.primary) s.custom.primary = colors.primary;
        if (!s.custom.secondary) s.custom.secondary = colors.secondary;
    }
    s.style = style;
    render();
}

// ------------------------------------------------------------------ inputs

function current() {
    return state[selectedTeamId];
}

function bindColor(which, key) {
    const picker = el(`teamEditor${which}`);
    const text = el(`teamEditor${which}Text`);
    picker.addEventListener("input", () => {
        current().custom[key] = picker.value;
        text.value = picker.value.toUpperCase();
    });
    text.addEventListener("change", () => {
        let value = text.value.trim();
        if (/^[0-9a-f]{6}$/i.test(value)) value = "#" + value;
        if (/^#[0-9a-f]{6}$/i.test(value)) {
            current().custom[key] = value.toLowerCase();
            picker.value = value.toLowerCase();
            text.value = value.toUpperCase();
        } else {
            text.value = picker.value.toUpperCase();
        }
    });
}

export function initTeamEditor() {
    if (!el("teamEditor")) return;
    el("teamEditorName").addEventListener("input", (e) => {
        current().custom.name = e.target.value;
        const team = teamInfo(selectedTeamId);
        el("teamEditorTeamButton").querySelector(".dropdown-label")
            .replaceChildren(optionContent(teamOptionLogo(team), teamOptionName(team)));
    });
    bindColor("Primary", "primary");
    bindColor("Secondary", "secondary");
    el("teamEditorLogoButton").addEventListener("click", () => el("teamEditorLogoInput").click());
    el("teamEditorLogoInput").addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        current().custom.logo = await readLogoFile(file);
        render();
    });
    el("teamEditorLogoReset").addEventListener("click", () => {
        current().custom.logo = null;
        render();
    });
    el("teamEditorMinimap").addEventListener("change", (e) => {
        current().minimap = e.target.checked;
    });
}

/** Name the editor shows for the game's custom team, for the team list. */
export function setCustomTeamName(name) {
    if (customTeam) customTeam.name = name || combined_dict[CUSTOM_TEAM_ID] || "Custom Team";
}

export { getEditorTeam };
