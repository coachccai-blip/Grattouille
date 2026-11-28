// La cinématique d'arrivée : un renard débarque du bateau du matin à Grattouille-les-Bains
// et trouve son premier ticket par terre. C'est une vidéo (public/intro.mp4, avec sa propre
// bande-son), jouée en plein écran par-dessus le reste.
//
// - Proposée d'elle-même à la première visite, avant de créer son compte ; ensuite, elle se
//   revoit depuis l'écran d'accueil et depuis les Souvenirs. Elle ne dit rien au serveur.
// - Un navigateur ne lance pas une vidéo sonore sans un geste : si elle ne part pas seule,
//   un grand bouton « Regarder » attend le premier appui. Toucher l'image met en pause.
// - « Passer » est toujours là ; la fin de la vidéo, ou Échap, referme aussi.
// - Sans réseau, elle n'arrive pas : on le dit, et on continue.
// - La musique d'ambiance se tait pendant la vidéo (src/fx/musique/regie.ts). Le réglage
//   « Son » coupé, elle se joue muette.
//
// Ce module n'est chargé qu'à la demande (App.tsx) : il ne pèse rien au démarrage.

import { useEffect, useRef, useState } from "react";
import { closeIntro, useGame } from "../../app/store";
import { t } from "../../i18n";
import { cx } from "../../ticket/parts";
import { Bouton } from "../../ui/Bouton";
import "./intro.css";

type Etat = "attente" | "lecture" | "pause" | "erreur";

export const VIDEO = "/intro.mp4";
export const AFFICHE = "/intro-affiche.jpg";

export default function Intro() {
  const son = useGame((s) => s.settings.son);
  const video = useRef<HTMLVideoElement>(null);
  const [etat, setEtat] = useState<Etat>("attente");

  const lancer = () => {
    const v = video.current;
    if (!v) return;
    void v.play().then(
      () => setEtat("lecture"),
      // Refusée sans geste du joueur : le bouton « Regarder » l'attend.
      () => setEtat((e) => (e === "erreur" ? e : "attente")),
    );
  };

  // Elle part d'elle-même quand le navigateur le permet (ouverte depuis un appui, ou muette).
  useEffect(() => {
    lancer();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeIntro();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const basculer = () => {
    const v = video.current;
    if (!v || etat === "erreur") return;
    if (v.paused) lancer();
    else {
      v.pause();
      setEtat("pause");
    }
  };

  return (
    <div
      className={cx("moment moment--intro", `intro--${etat}`)}
      role="dialog"
      aria-modal="true"
      aria-label={t("Arrivée à Grattouille-les-Bains")}
      data-plein-ecran=""
    >
      <video
        ref={video}
        className="intro__video"
        src={VIDEO}
        poster={AFFICHE}
        playsInline
        preload="auto"
        muted={!son}
        onEnded={closeIntro}
        onError={() => setEtat("erreur")}
        onPlaying={() => setEtat("lecture")}
        aria-label={t("Un renard débarque du bateau du matin et trouve un ticket par terre.")}
      />

      {/* Toute l'image se touche : pause, reprise. */}
      {etat !== "erreur" && (
        <button
          type="button"
          className="intro__toucher"
          onClick={basculer}
          aria-label={etat === "lecture" ? t("Mettre en pause") : t("Regarder")}
        >
          {etat !== "lecture" && (
            <span className="intro__lecture" aria-hidden="true">
              <svg viewBox="0 0 40 40" width="40" height="40" focusable="false"><path d="M14 9.5v21L31 20Z" fill="currentColor" /></svg>
            </span>
          )}
        </button>
      )}

      {etat === "attente" && <p className="intro__titre" aria-hidden="true">{t("Regarder")}</p>}

      {etat === "erreur" && (
        <div className="intro__erreur" role="status">
          <p>{t("La vidéo n'arrive pas. Vérifie ta connexion.")}</p>
          <Bouton bloc onClick={closeIntro}>{t("Continuer sans la vidéo")}</Bouton>
        </div>
      )}

      {etat !== "erreur" && (
        <button type="button" className="intro__passer" onClick={closeIntro} data-son="retour">
          {t("Passer")}
        </button>
      )}
    </div>
  );
}
