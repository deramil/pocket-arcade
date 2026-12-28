import { openLudo } from "./ludo-ui.js";

const lang = localStorage.ludoLanguage === "fa" ? "fa" : "en";
document.documentElement.lang = lang;
document.documentElement.dir = lang === "fa" ? "rtl" : "ltr";
let audio;
const sound = () => localStorage.sound !== "off";
openLudo(document.querySelector("main"), {
  lang,
  key: sessionStorage.ludoKey || "ludo:v1:guest",
  sound,
  toggleSound() {
    localStorage.sound = sound() ? "off" : "on";
  },
  audioContext() {
    if (!sound() || !window.AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume().catch(() => {});
    return audio;
  },
  feedback(success) {
    if (localStorage.haptics !== "off") navigator.vibrate?.(success ? 60 : 15);
  },
  exit() {
    location.replace("/");
  },
});
