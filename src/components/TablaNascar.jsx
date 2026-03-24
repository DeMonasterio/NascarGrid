import {
  memo,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
} from "react";
import domtoimage from "dom-to-image-more";

const FALLBACK_ACCENT = "#8899aa";
const TOTAL_ROWS = 10;
const assetImages = import.meta.glob("../assets/*.{jpg,jpeg,png,webp}", {
  eager: true,
  import: "default",
});
const pilotNameByNumber = {
  0: "Jack Sprague",
  1: "Steve Park",
  2: "Rusty Wallace",
  5: "Terry Labonte",
  6: "Mark Martin",
  8: "Dale Earnhardt Jr.",
  9: "Bill Elliott",
  11: "Brett Bodine",
  12: "Ryan Newman",
  15: "Michael Waltrip",
  17: "Matt Kenseth",
  18: "Bobby Labonte",
  20: "Tony Stewart",
  22: "Ward Burton",
  24: "Jeff Gordon",
  29: "Kevin Harvick",
  38: "Elliott Sadler",
  40: "Sterling Marlin",
  42: "Jamie McMurray",
  43: "John Andretti",
  48: "Jimmie Johnson",
  88: "Dale Jarrett",
  97: "Kurt Busch",
  99: "Jeff Burton",
};
const accentByNumber = {
  2: "#d1548a",
  5: "#d1a54f",
  6: "#54d37d",
  8: "#de8a2a",
  9: "#6fb1ff",
  12: "#f4b635",
  15: "#6bd0a0",
  17: "#4db8ff",
  18: "#d5b35b",
  20: "#f04f39",
  22: "#2bc4b0",
  24: "#f6c84d",
  29: "#d7dee8",
  38: "#6fb5ff",
  40: "#bcb6aa",
  42: "#88d0ff",
  43: "#f26161",
  48: "#52a7ff",
  88: "#f26161",
  97: "#6fd3b0",
  99: "#d7dee8",
};

const imageMapFromAssets = Object.entries(assetImages).reduce((acc, [path, url]) => {
  const match = path.match(/\/(\d+)\.(jpg|jpeg|png|webp)$/i);

  if (match) {
    acc[Number(match[1])] = url;
  }

  return acc;
}, {});
const pilotosBase = Object.keys(imageMapFromAssets)
  .map(Number)
  .sort((a, b) => a - b)
  .map((number) => ({
    no: number,
    name: pilotNameByNumber[number] ?? `Piloto #${String(number).padStart(2, "0")}`,
    accent: accentByNumber[number] ?? FALLBACK_ACCENT,
  }));

const createInitialRows = () =>
  Array.from({ length: TOTAL_ROWS }, (_, index) => ({
    place: index + 1,
    number: "",
    driver: "",
    start: "",
    pts: "-",
    bonus: "-",
    ledVueltas: "0",
    accent: FALLBACK_ACCENT,
    imageUrl: "",
    hasBrokenImage: false,
  }));

const clampWholeNumber = (value) => {
  if (value === "") {
    return "";
  }

  const numericValue = Number(value);

  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return "";
  }

  return String(Math.trunc(numericValue));
};

const normalizeStatValue = (value) => {
  if (value === "" || value === "-") {
    return "-";
  }

  return clampWholeNumber(value);
};

const preloadBoardImages = async (node) => {
  const images = Array.from(node.querySelectorAll("img"));

  await Promise.all(
    images.map((image) => {
      if (!image.currentSrc && !image.src) {
        return Promise.resolve();
      }

      if (image.complete && image.naturalWidth > 0) {
        return Promise.resolve();
      }

      return new Promise((resolve) => {
        const cleanUp = () => {
          image.removeEventListener("load", cleanUp);
          image.removeEventListener("error", cleanUp);
          resolve();
        };

        image.addEventListener("load", cleanUp, { once: true });
        image.addEventListener("error", cleanUp, { once: true });
      });
    })
  );
};

const EditorRow = memo(function EditorRow({
  row,
  pilotoOptions,
  onNumberChange,
  onRowChange,
}) {
  return (
    <div className="editor-row" role="row">
      <select
        value={row.number}
        onChange={(event) => onNumberChange(row.place - 1, event.target.value)}
        aria-label={`Numero del piloto en posicion ${row.place}`}
        className="pilot-select"
      >
        <option value="">Seleccionar piloto...</option>
        {pilotoOptions.map((piloto) => (
          <option key={piloto.no} value={piloto.no}>
            {`${piloto.no} - ${piloto.name}`}
          </option>
        ))}
      </select>

      <input
        type="number"
        min="0"
        value={row.start}
        onChange={(event) =>
          onRowChange(row.place - 1, "start", event.target.value)
        }
        aria-label={`Posicion de largada de ${row.driver || row.place}`}
      />

      <input
        type="text"
        inputMode="numeric"
        value={row.pts}
        onChange={(event) => onRowChange(row.place - 1, "pts", event.target.value)}
        aria-label={`Puntos de ${row.driver || row.place}`}
      />

      <input
        type="text"
        inputMode="numeric"
        value={row.bonus}
        onChange={(event) =>
          onRowChange(row.place - 1, "bonus", event.target.value)
        }
        aria-label={`Bonus de ${row.driver || row.place}`}
      />

      <input
        type="number"
        min="0"
        value={row.ledVueltas}
        onChange={(event) =>
          onRowChange(row.place - 1, "ledVueltas", event.target.value)
        }
        aria-label={`Vueltas lideradas de ${row.driver || row.place}`}
      />
    </div>
  );
});

const PreviewRow = memo(function PreviewRow({ row, onImageError, totalLaps }) {
  const lapCount = Number(row.ledVueltas) || 0;
  const lapShare = totalLaps > 0 ? Math.min((lapCount / totalLaps) * 100, 100) : 0;

  return (
    <div className="standings-row" role="row">
      <span className="standings-place">{row.place}</span>

      <span className="car-cell">
        {row.imageUrl && !row.hasBrokenImage ? (
          <img
            className="car-image"
            src={row.imageUrl}
            alt={`Auto ${row.number || "--"}`}
            loading="eager"
            decoding="sync"
            onError={onImageError}
          />
        ) : (
          <span className="car-badge" style={{ "--accent": row.accent }}>
            #{row.number || "--"}
          </span>
        )}
      </span>

      <span className="driver-cell">
        <strong>{row.driver || "Vacante"}</strong>
        <small>{row.number ? `Car ${row.number}` : "Selecciona un piloto"}</small>
      </span>

      <span>{row.start || "--"}</span>
      <span>{row.pts || "--"}</span>
      <span>{row.bonus || "--"}</span>

      <span className="led-cell">
        <strong>
          {lapCount}/{totalLaps || 0}
        </strong>
        <span className="led-track" aria-hidden="true">
          <span
            className="led-fill"
            style={{ width: `${lapShare}%`, "--accent": row.accent }}
          />
        </span>
      </span>
    </div>
  );
});

export default function TablaNascar() {
  const [rows, setRows] = useState(createInitialRows);
  const [pista, setPista] = useState("California Speedway");
  const [copa, setCopa] = useState("Friendly Race");
  const [vueltasTotales, setVueltasTotales] = useState("63");
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState("");

  const boardRef = useRef(null);

  const deferredRows = useDeferredValue(rows);
  const deferredPista = useDeferredValue(pista);
  const deferredCopa = useDeferredValue(copa);
  const totalLaps = Number(vueltasTotales) || 0;
  const deferredTotalLaps = useDeferredValue(totalLaps);

  const pilotos = useMemo(
    () =>
      pilotosBase.map((piloto) => ({
        ...piloto,
        imageUrl: imageMapFromAssets[piloto.no] ?? "",
      })),
    []
  );

  const assignedNumbers = useMemo(
    () => rows.map((row) => row.number).filter(Boolean),
    [rows]
  );

  const summary = useMemo(() => {
    const rowsWithDriver = rows.filter((row) => row.driver.trim());

    return {
      rowsWithDriver,
      leader: rowsWithDriver[0]?.driver || "Sin definir",
      totalPoints: rowsWithDriver.reduce(
        (sum, row) => sum + (Number(row.pts) || 0),
        0
      ),
      totalBonus: rowsWithDriver.reduce(
        (sum, row) => sum + (Number(row.bonus) || 0),
        0
      ),
      loadedImages: Object.keys(imageMapFromAssets).length,
    };
  }, [rows]);

  const handleMetaChange = (setter, value) => {
    setter(value);
    setDownloadStatus("");
  };

  const handleNumberChange = (index, value) => {
    const piloto = pilotos.find((item) => item.no === Number(value));

    setRows((currentRows) =>
      currentRows.map((row, rowIndex) =>
        rowIndex === index
          ? {
              ...row,
              number: value,
              driver: piloto ? piloto.name : "",
              accent: piloto ? piloto.accent : FALLBACK_ACCENT,
              imageUrl: piloto?.imageUrl ?? "",
              hasBrokenImage: false,
            }
          : row
      )
    );

    setDownloadStatus("");
  };

  const handleRowChange = (index, field, rawValue) => {
    const value =
      field === "driver"
        ? rawValue
        : field === "pts" || field === "bonus"
          ? normalizeStatValue(rawValue)
          : clampWholeNumber(rawValue);

    setRows((currentRows) =>
      currentRows.map((row, rowIndex) =>
        rowIndex === index ? { ...row, [field]: value } : row
      )
    );

    setDownloadStatus("");
  };

  const handleImageError = (place) => {
    setRows((currentRows) =>
      currentRows.map((row) =>
        row.place === place ? { ...row, hasBrokenImage: true } : row
      )
    );
  };

  const getOptionsForRow = (currentNumber) =>
    pilotos.filter(
      (piloto) =>
        piloto.no === Number(currentNumber) ||
        !assignedNumbers.includes(String(piloto.no))
    );

  const downloadPNG = async () => {
    if (!boardRef.current || isDownloading) {
      return;
    }

    try {
      setIsDownloading(true);
      setDownloadStatus("");

      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      await preloadBoardImages(boardRef.current);
      await new Promise((resolve) => window.requestAnimationFrame(resolve));

      const node = boardRef.current;
      const scale = Math.max(window.devicePixelRatio || 1, 2);
      const width = node.offsetWidth;
      const height = node.offsetHeight;

      const blob = await domtoimage.toBlob(node, {
        bgcolor: "#081521",
        cacheBust: true,
        width: width * scale,
        height: height * scale,
        style: {
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          width: `${width}px`,
          height: `${height}px`,
        },
      });

      if (!blob) {
        throw new Error("No se pudo generar el archivo.");
      }

      const fileName = `${pista || "track"}-${copa || "race"}-standings.png`
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "");

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = blobUrl;
      link.download = fileName || "nascar-standings.png";
      link.click();

      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      setDownloadStatus("PNG listo. La tarjeta exporto las imagenes detectadas desde assets.");
    } catch (error) {
      console.error("Error generando PNG:", error);
      setDownloadStatus(
        "La exportacion fallo. Revise la consola del navegador para mas detalle."
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <main className="app-shell">
      <section className="layout-grid">
        <aside className="control-panel" aria-label="Panel de edicion">
          <div className="panel-block">
            <p className="eyebrow">Editor</p>
            <h1>Tabla NASCAR retro</h1>
            <p className="panel-copy">
              Arma la tabla final, elegi los pilotos desde los autos disponibles
              y exporta la placa en PNG lista para compartir.
            </p>
          </div>

          <div className="panel-block meta-grid">
            <label className="field">
              <span>Track</span>
              <input
                value={pista}
                onChange={(event) => handleMetaChange(setPista, event.target.value)}
                placeholder="California Speedway"
              />
            </label>
            <label className="field">
              <span>Event</span>
              <input
                value={copa}
                onChange={(event) => handleMetaChange(setCopa, event.target.value)}
                placeholder="Friendly Race"
              />
            </label>
            <label className="field">
              <span>Scheduled Laps</span>
              <input
                type="number"
                min="0"
                value={vueltasTotales}
                onChange={(event) =>
                  handleMetaChange(
                    setVueltasTotales,
                    clampWholeNumber(event.target.value)
                  )
                }
              />
            </label>
            <div className="meta-preview" aria-hidden="true">
              <span className="meta-preview-label">Broadcast line</span>
              <strong>
                {(pista || "Track").toUpperCase()} {""}
                {(copa || "Event").toUpperCase()}
              </strong>
            </div>
          </div>

          <div className="panel-block stats-strip" aria-label="Resumen">
            <div className="stat-card">
              <span className="stat-label">Pilotos en assets</span>
              <strong>{summary.loadedImages}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Pilotos cargados</span>
              <strong>{summary.rowsWithDriver.length}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Lider actual</span>
              <strong>{summary.leader}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Puntos totales</span>
              <strong>{summary.totalPoints}</strong>
            </div>
            <div className="stat-card">
              <span className="stat-label">Bonus total</span>
              <strong>{summary.totalBonus}</strong>
            </div>
          </div>

          <div className="panel-block">
            <div className="editor-table" role="table" aria-label="Editor de posiciones">
              <div className="editor-row editor-head" role="row">
                <span>Auto / Piloto</span>
                <span>Start</span>
                <span>Pts</span>
                <span>Bonus</span>
                <span>Led</span>
              </div>

              {rows.map((row) => (
                <EditorRow
                  key={row.place}
                  row={row}
                  pilotoOptions={getOptionsForRow(row.number)}
                  onNumberChange={handleNumberChange}
                  onRowChange={handleRowChange}
                />
              ))}
            </div>
          </div>

          <div className="panel-block actions-row">
            <button
              type="button"
              className="primary-button"
              onClick={downloadPNG}
              disabled={isDownloading}
            >
              {isDownloading ? "Generando PNG..." : "Descargar PNG"}
            </button>
            <p className="status-copy" aria-live="polite">
              {downloadStatus ||
                "Los pilotos ya usados desaparecen del resto de los selectores para evitar duplicados."}
            </p>
          </div>
        </aside>

        <section className="preview-panel" aria-label="Vista previa exportable">
          <div className="capture-board" ref={boardRef}>
            <div className="board-rails" aria-hidden="true" />
            <header className="board-header">
              <h2 className="board-title-line">
                {(deferredPista || "Track name").toUpperCase()}{" "}
                {(deferredCopa || "Race name").toUpperCase()} - POST RACE STANDINGS
              </h2>
            </header>

            <div className="standings-table" role="table" aria-label="Post race standings">
              <div className="standings-row standings-head" role="row">
                <span>Place</span>
                <span>Car</span>
                <span>Driver</span>
                <span>Start</span>
                <span>Pts</span>
                <span>Bonus</span>
                <span>Led</span>
              </div>

              {deferredRows.map((row) => (
                <PreviewRow
                  key={`preview-${row.place}`}
                  row={row}
                  totalLaps={deferredTotalLaps}
                  onImageError={() => handleImageError(row.place)}
                />
              ))}
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}
