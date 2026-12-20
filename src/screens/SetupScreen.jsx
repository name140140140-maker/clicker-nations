import { useMemo, useState } from "react";
import { Button } from "../ui/kit.jsx";
import { MapPreview } from "../ui/MapPreview.jsx";
import { CountryPicker } from "./CountryPicker.jsx";
import { SHORT_MAP_IDS } from "../../shared/maps/index.js";
import { getMap } from "../../shared/terrain.js";
import { countryName } from "../i18n/index.js";
import { useApp } from "../ctx.js";

/* Коротка гра: вибір карти й країни */
export function SetupScreen({ onStart, onBack }) {
  const { t, lang, showBack } = useApp();
  const [mapId, setMapId] = useState("eu");
  const map = getMap(mapId);
  /* За замовчуванням: Україна (якщо є на карті), інакше найбільша країна карти */
  const defaultCountry = (m) => {
    const ua = m.countries.findIndex((c) => c.id === "ukraine");
    return m.playable.includes(ua) ? ua : m.playable.reduce((a, k) => (m.members[k].length > m.members[a].length ? k : a), m.playable[0]);
  };
  const [country, setCountry] = useState(() => defaultCountry(getMap("eu")));
  const pickMap = (id) => { setMapId(id); setCountry(defaultCountry(getMap(id))); };
  const random = () => setCountry(map.playable[(Math.random() * map.playable.length) | 0]);
  const name = useMemo(() => countryName(lang, map.countries[country]?.id), [lang, map, country]);
  return (
    <main className="screen screen--fixed">
      <div className="setup-bar">
        {showBack ? <Button size="sm" icon="back" aria-label={t("common.back")} onClick={onBack} /> : null}
        <h1 className="screen__title grow" style={{ margin: "8px 0" }}>{t("setup.title")}</h1>
      </div>
      <h2 className="pix section">{t("setup.map")}</h2>
      <div className="map-scroller" role="radiogroup" aria-label={t("setup.map")}>
        {SHORT_MAP_IDS.map((id) => (
          <button key={id} type="button" className="map-card" role="radio" aria-checked={mapId === id} aria-pressed={mapId === id} onClick={() => pickMap(id)}>
            <MapPreview mapId={id} />
            {t(`maps.${id}`)}
          </button>
        ))}
      </div>
      <h2 className="pix section">{t("setup.country")}</h2>
      <div className="picker"><CountryPicker mapId={mapId} value={country} onChange={setCountry} /></div>
      <div className="setup-actions">
        <div className="setup-bar">
          <Button icon="dice" iconSize={36} onClick={random} aria-label={t("setup.random")} />
          <Button block variant="success" size="lg" onClick={() => onStart({ mapId, country })}>{t("setup.start")}: {name}</Button>
        </div>
      </div>
    </main>
  );
}
