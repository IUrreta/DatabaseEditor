// Country flags are bundled with the app (flag-icons, MIT) so they work offline
// and don't depend on third-party flag services.
export function getFlagUrl(countryCode) {
    const code = String(countryCode || "").trim().toLowerCase();
    if (!/^[a-z]{2}$/.test(code)) return "assets/images/unknown-track.svg";
    return `assets/flags/${code}.svg`;
}
