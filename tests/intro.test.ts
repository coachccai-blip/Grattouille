// La cinématique d'arrivée : une vidéo (public/intro.mp4), proposée d'elle-même à la première
// visite, avant le compte, puis revue depuis l'accueil ou les Souvenirs. Elle ne dit rien au
// serveur, se souvient sur l'appareil d'avoir été proposée, et fait taire la musique.

import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const lire = (chemin: string) => readFileSync(`${root}${chemin}`, "utf8");

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("la vidéo", () => {
  it("est publiée avec son affiche, en MP4 qui démarre avant d'être tout téléchargé", () => {
    const video = readFileSync(`${root}public/intro.mp4`);
    expect(video.subarray(4, 8).toString("latin1")).toBe("ftyp");
    // L'index (« moov ») vient avant les images (« mdat ») : la lecture commence tout de suite.
    expect(video.indexOf("moov")).toBeLessThan(video.indexOf("mdat"));
    expect(statSync(`${root}public/intro.mp4`).size).toBeLessThan(10 * 1024 * 1024);
    const affiche = readFileSync(`${root}public/intro-affiche.jpg`);
    expect([affiche[0], affiche[1]]).toEqual([0xff, 0xd8]);
  });
});

describe("le magasin d'état", () => {
  async function magasin(settings: string | null) {
    vi.resetModules();
    const store: Record<string, string> = settings === null ? {} : { "grattouille.settings": settings };
    vi.stubGlobal("window", {
      setTimeout, clearTimeout, location: { search: "" },
      localStorage: {
        getItem: (k: string) => store[k] ?? null,
        setItem: (k: string, v: string) => { store[k] = v; },
        removeItem: (k: string) => { delete store[k]; },
      },
    });
    const persist = await import("../src/app/persist");
    const m = await import("../src/app/store");
    m.useGame.setState({ settings: persist.loadSettings() });
    return { ...m, store };
  }

  it("des réglages d'avant la vidéo : elle n'a pas encore été proposée", async () => {
    const m = await magasin(JSON.stringify({ son: true, langue: "fr" }));
    expect(m.useGame.getState().settings.intro).toBe(false);
    expect((await magasin(null)).useGame.getState().settings.intro).toBe(false);
  });

  it("s'ouvre, couvre le jeu, puis se referme pour de bon", async () => {
    const m = await magasin(null);
    expect([m.useGame.getState().intro, m.isCovered(m.useGame.getState())]).toEqual([false, false]);
    m.openIntro();
    expect([m.useGame.getState().intro, m.isCovered(m.useGame.getState())]).toEqual([true, true]);
    m.closeIntro();
    expect([m.useGame.getState().intro, m.useGame.getState().settings.intro]).toEqual([false, true]);
    // Retenue sur l'appareil, dans les réglages existants : pas de nouvelle clé.
    expect(Object.keys(m.store)).toEqual(["grattouille.settings"]);
    expect(JSON.parse(m.store["grattouille.settings"]!).intro).toBe(true);
    // Revue plus tard (les Souvenirs) : elle s'ouvre de nouveau.
    m.openIntro();
    expect(m.useGame.getState().intro).toBe(true);
  });

  it("la musique se tait pendant la vidéo", async () => {
    vi.resetModules();
    const { sceneDe } = await import("../src/fx/musique/regie");
    const jeu = { phase: "bienvenue", welcome: false, ending: false, trueEnding: false, openings: [], player: null, revealed: [] } as const;
    expect(sceneDe({ ...jeu, intro: false } as never, [{ name: "domaine" }], 0).theme).toBe("ville");
    expect(sceneDe({ ...jeu, intro: true } as never, [{ name: "domaine" }], 0).theme).toBeNull();
  });
});

describe("le câblage", () => {
  it("l'accueil la propose à la première visite, et garde de quoi la revoir", () => {
    const accueil = lire("src/screens/bienvenue/Bienvenue.tsx");
    expect(accueil).toMatch(/if \(!introVue\) openIntro\(\);/);
    expect(accueil).toMatch(/onClick=\{openIntro\}>\{t\("Revoir l'arrivée au port"\)\}/);
  });

  it("les Souvenirs la gardent, toujours ouverte", () => {
    const souvenirs = lire("src/screens/souvenirs/Souvenirs.tsx");
    expect(souvenirs).toMatch(/t\("Le bateau du matin"\)/);
    expect(souvenirs).toMatch(/onClick=\{openIntro\}/);
  });

  it("la coquille la charge à la demande, par-dessus l'accueil comme par-dessus le jeu", () => {
    const app = lire("src/App.tsx");
    expect(app).toMatch(/lazy<ComponentType>\(\(\) => import\("\.\/screens\/intro\/Intro"\)\.catch/);
    expect(app).toMatch(/\{intro && \(phase === "bienvenue" \|\| phase === "jeu"\) && <Suspense fallback=\{null\}><Intro \/><\/Suspense>\}/);
    expect(app).toMatch(/inert=\{moment \|\| trueEnding \|\| intro\}/);
    const lecteur = lire("src/screens/intro/Intro.tsx");
    // Elle ne parle jamais au serveur.
    expect(lecteur).not.toMatch(/\bapi\.|fetch\(/);
    expect(lecteur).toMatch(/onEnded=\{closeIntro\}/);
    expect(lecteur).toMatch(/playsInline/);
    expect(lecteur).toMatch(/muted=\{!son\}/);
  });
});
