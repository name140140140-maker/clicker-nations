import { useEffect, useMemo, useRef } from "react";
import { getMap } from "../../shared/terrain.js";
import { countryName } from "../i18n/index.js";
import { MapPreview } from "../ui/MapPreview.jsx";
import { useApp } from "../ctx.js";

/* Мініатюра карти з підсвіченою країною + прокручуваний список країн (за алфавітом поточної мови) */
export function CountryPicker({ mapId, value, onChange, allowAny, anyLabel }) {
  const { lang, t } = useApp();
  const map = getMap(mapId);
  const list = useMemo(() => map.playable.map((k) => ({ k, id: map.countries[k].id, name: countryName(lang, map.countries[k].id) })).sort((a, b) => a.name.localeCompare(b.name, lang)), [map, lang]);
  const listRef = useRef(null);
  /* вибрана країна завжди видна в списку */
  useEffect(() => {
    const box = listRef.current, el = box?.querySelector('[aria-pressed="true"]');
    if (box && el) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 2 + el.clientHeight / 2);
  }, [value, mapId]);
  return (
    <>
      <div className="preview-wrap"><MapPreview mapId={mapId} highlight={value ?? -1} /></div>
      <div ref={listRef} className="panel panel--tight country-list" role="listbox" aria-label={t("setup.country")}>
        {allowAny ? <button type="button" className="country" role="option" aria-selected={value == null} aria-pressed={value == null} onClick={() => onChange(null)}>{anyLabel}</button> : null}
        {list.map((c) => (
          <button key={c.id} type="button" className="country" role="option" aria-selected={value === c.k} aria-pressed={value === c.k} onClick={() => onChange(c.k)}>
            {c.name}<small>{map.members[c.k].length}</small>
          </button>
        ))}
      </div>
    </>
  );
}
