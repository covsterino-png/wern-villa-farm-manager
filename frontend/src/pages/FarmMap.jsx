import { useEffect, useState } from "react";
import { API } from "../api";
import { WERN_VILLA_BUILDINGS } from "./outbuildingsData";

export default function FarmMap({ onOpenOutbuildings }) {
  const [fieldStatus, setFieldStatus] =
    useState([]);
  const [farm, setFarm] = useState("Wern Villa");
  const [fieldMerges, setFieldMerges] = useState([]);
  const [fieldGrazingAreaLoaded, setFieldGrazingAreaLoaded] = useState(false);
  const [fieldGrazingAreaSaving, setFieldGrazingAreaSaving] = useState(false);
  const [fieldGrazingAreaError, setFieldGrazingAreaError] = useState("");
  const [editingFieldMerges, setEditingFieldMerges] = useState(false);

  useEffect(() => {
    fetch(`${API}/field-status`)
      .then((res) => res.json())
      .then((data) => setFieldStatus(Array.isArray(data) ? data : []))
      .catch(console.error);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/field-grazing-area`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to load the active grazing area.");
        }
        if (
          !data ||
          !Array.isArray(data.fields) ||
          data.fields.some((name) => typeof name !== "string")
        ) {
          throw new Error("The server returned an invalid grazing area.");
        }
        if (!cancelled) {
          setFieldMerges(data.fields.length ? [data.fields] : []);
        }
      })
      .catch((error) => {
        console.error("Failed to load the active grazing area:", error);
        if (!cancelled) {
          setFieldGrazingAreaError(error.message);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setFieldGrazingAreaLoaded(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const saveFieldGrazingArea = async (fields) => {
    setFieldGrazingAreaSaving(true);
    setFieldGrazingAreaError("");
    try {
      const response = await fetch(`${API}/field-grazing-area`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to save the grazing area.");
      }
      if (
        !data ||
        !Array.isArray(data.fields) ||
        data.fields.some((name) => typeof name !== "string")
      ) {
        throw new Error("The server returned an invalid grazing area.");
      }
      setFieldMerges(data.fields.length ? [data.fields] : []);

      const statusResponse = await fetch(`${API}/field-status`);
      const statusData = await statusResponse.json();
      if (!statusResponse.ok) {
        throw new Error(statusData.error || "Grazing area saved, but field status could not be refreshed.");
      }
      if (!Array.isArray(statusData)) {
        throw new Error("Grazing area saved, but the server returned invalid field status.");
      }
      setFieldStatus(statusData);
    } catch (error) {
      console.error("Failed to save the active grazing area:", error);
      setFieldGrazingAreaError(error.message);
    } finally {
      setFieldGrazingAreaSaving(false);
    }
  };

  const fieldsForFarm = fieldStatus.filter(
    (f) => (f.farm || "Gellidywyll") === farm
  );

  const grazingFields = fieldsForFarm.filter(
    (f) => (f.type || "field") !== "building"
  );

  const field1 = fieldsForFarm.find(
    (f) => Number(f.position) === 1
  );

  const field2 = fieldsForFarm.find(
    (f) => Number(f.position) === 2
  );

  const field3 = fieldsForFarm.find(
    (f) => Number(f.position) === 3
  );

  const field4 = fieldsForFarm.find(
    (f) => Number(f.position) === 4
  );

  const positionedFields = fieldsForFarm
    .filter((field) => Number(field.position) >= 1 && Number(field.position) <= 4)
    .sort((a, b) => Number(a.position) - Number(b.position));
  const mergeOptions = buildFieldMergeOptions(positionedFields);
  const selectedMerge = mergeOptions.find((option) =>
    sameFieldNames(
      fieldMerges[0] ?? [],
      option.fields.map((field) => field.name)
    )
  );
  const mergedFields = selectedMerge?.fields ?? [];
  const mergeAnchor = mergedFields.find((field) =>
    field.name.toLowerCase().includes("paddock")
  );
  const mergedFieldNames = new Set(
    mergedFields.map((field) => field.name.trim().toLowerCase())
  );
  const mergedSummary = mergedFields.length
    ? summarizeFields(mergedFields)
    : null;

  const getColour = (field) => {
    if (!field) return "#555";

    if (field.occupied || Number(field.sheepCount) > 0) {
      return "#2196f3";
    }

    if (field.daysEmpty >= 30) {
      return "#4caf50";
    }

    if (field.daysEmpty >= 14) {
      return "#ff9800";
    }

    return "#f44336";
  };

  const renderMapField = (field, height) => {
    if (!field) {
      return (
        <FieldCard
          name="Loading..."
          colour="#555"
          sheep={0}
          groups={[]}
          occupied={false}
          daysEmpty={0}
          size={0}
          height={height}
        />
      );
    }

    if (mergedFieldNames.has(field.name.trim().toLowerCase())) {
      if (field.name.trim().toLowerCase() === mergeAnchor?.name.trim().toLowerCase()) {
        return (
          <FieldCard
            name={`🌱 ${mergedSummary.name}`}
            colour={getColour(mergedSummary)}
            sheep={mergedSummary.sheepCount}
            groups={mergedSummary.groups}
            occupied={mergedSummary.occupied}
            daysEmpty={mergedSummary.daysEmpty}
            size={mergedSummary.size}
            height={height}
          />
        );
      }

      return (
        <GroupedFieldCard
          name={field.name}
          anchorName={mergeAnchor?.name ?? "Paddock"}
          height={height}
        />
      );
    }

    return (
      <FieldCard
        name={`🌱 ${field.name}`}
        colour={getColour(field)}
        sheep={field.sheepCount ?? 0}
        groups={field.groups ?? []}
        occupied={field.occupied || Number(field.sheepCount) > 0}
        daysEmpty={field.daysEmpty ?? 0}
        size={field.size ?? 0}
        height={height}
      />
    );
  };

  const buildings = WERN_VILLA_BUILDINGS.map((name) => {
    const match = fieldsForFarm.find(
      (f) => (f.name || "").trim().toLowerCase() === name.toLowerCase()
    );

    return {
      name,
      sheep: Number(match?.sheepCount) || 0,
      groups: match?.groups ?? [],
    };
  });

  const sheepInBuildings = buildings.reduce(
    (total, b) => total + b.sheep,
    0
  );

  const totalSheepOnFarm = fieldsForFarm.reduce(
    (total, field) => total + (Number(field.sheepCount) || 0),
    0
  );

  const homeYardCard = (
    <HomeYardCard
      onOpenOutbuildings={onOpenOutbuildings}
      buildingCount={WERN_VILLA_BUILDINGS.length}
      sheepCount={sheepInBuildings}
    />
  );

  return (
    <div>
      <h1
        style={{
          color: "#03a9f4",
          marginBottom: "12px",
        }}
      >
        🗺️ {farm}
      </h1>

      <div
        style={{
          display: "flex",
          gap: "8px",
          marginBottom: "8px",
          justifyContent: "center",
          flexWrap: "wrap",
        }}
      >
        {["Gellidywyll", "Wern Villa"].map((option) => (
          <button
            key={option}
            onClick={() => setFarm(option)}
            style={{
              background: farm === option ? "#03a9f4" : "#2b2b2b",
              color: "white",
              border: "none",
              padding: "10px 16px",
              borderRadius: "10px",
              cursor: "pointer",
              fontWeight: farm === option ? "bold" : "normal",
            }}
          >
            {option}
          </button>
        ))}
      </div>

      <div style={{ color: "#aaa", marginBottom: "16px" }}>
        {grazingFields.length} fields · 🐑 {totalSheepOnFarm} sheep
      </div>

      {farm === "Wern Villa" && (
        <div style={{ marginBottom: "12px", textAlign: "center" }}>
          <button
            onClick={() => setEditingFieldMerges((editing) => !editing)}
            style={{
              background: editingFieldMerges ? "#03a9f4" : "#37474f",
              color: "white",
              border: "none",
              borderRadius: "10px",
              padding: "6px 12px",
              cursor: "pointer",
              fontSize: "0.8rem",
            }}
          >
            {editingFieldMerges ? "Done" : "Merge fields"}
          </button>
        </div>
      )}

      {farm === "Wern Villa" && fieldGrazingAreaError && (
        <div
          role="alert"
          style={{ color: "#ff8a80", textAlign: "center", marginBottom: "12px" }}
        >
          {fieldGrazingAreaError}
        </div>
      )}

      {farm === "Wern Villa" && editingFieldMerges && (
        <div
          style={{
            maxWidth: "550px",
            margin: "0 auto 16px",
            display: "grid",
            gap: "8px",
            color: "#aaa",
          }}
        >
          <div>Choose the area being grazed. Field positions stay fixed on the map.</div>
          {!fieldGrazingAreaLoaded && <div>Loading current grazing area...</div>}
          {fieldGrazingAreaSaving && <div>Saving grazing area...</div>}
          {mergeOptions.map((option) => (
            <button
              key={option.label}
              disabled={!fieldGrazingAreaLoaded || fieldGrazingAreaSaving}
              onClick={() => saveFieldGrazingArea(
                option.fields.map((field) => field.name)
              )}
              style={{
                ...mergeButtonStyle,
                background:
                  selectedMerge?.label === option.label ? "#03a9f4" : "#263238",
              }}
            >
              {option.label}
            </button>
          ))}
          <button
            disabled={!fieldGrazingAreaLoaded || fieldGrazingAreaSaving}
            onClick={() => saveFieldGrazingArea([])}
            style={{
              ...mergeButtonStyle,
              background: selectedMerge ? "#263238" : "#03a9f4",
            }}
          >
            Keep fields separate
          </button>
        </div>
      )}

      {farm === "Wern Villa" ? (
      <div
        style={{
          maxWidth: "550px",
          margin: "0 auto",
          display: "grid",
          gap: "12px",
        }}
      >
        {renderMapField(field1, "120px")}
        {renderMapField(field2, "120px")}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "12px",
          }}
        >
          {renderMapField(field3, "168px")}
          {renderMapField(field4, "280px")}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "12px",
            marginTop: "-112px",
          }}
        >
          {homeYardCard}
          <div />
        </div>
      </div>
      ) : grazingFields.length === 0 ? (
        <div
          style={{
            background: "#1f1f1f",
            padding: "20px",
            borderRadius: "12px",
            color: "#aaa",
          }}
        >
          No fields recorded for {farm} yet. Add them on the Fields page.
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              window.innerWidth < 768
                ? "repeat(2, minmax(0, 1fr))"
                : "repeat(auto-fill, minmax(220px, 1fr))",
            gap: "12px",
          }}
        >
          {grazingFields.map((field) => (
            <FieldCard
              key={field.name}
              name={`🌱 ${field.name}`}
              colour={getColour(field)}
              sheep={field.sheepCount ?? 0}
              groups={field.groups ?? []}
              occupied={field.occupied}
              daysEmpty={field.daysEmpty ?? 0}
              size={field.size ?? 0}
              height="auto"
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FieldCard({
  name,
  colour,
  sheep,
  groups,
  occupied,
  daysEmpty,
  size,
  height,
}) {
  return (
    <div
      style={{
        background: colour,
        borderRadius: "20px",
        padding: "16px",
        color: "white",
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        boxShadow:
          "0 4px 12px rgba(0,0,0,0.3)",
      }}
    >
      <strong>{name}</strong>

      <div>
        <div>
          {occupied
            ? "🔵 Occupied"
            : "⚪ Empty"}
        </div>

        <div>
          🐑 {sheep} Sheep
        </div>

        <div>
          📏 {size} acres
        </div>

        {groups?.length > 0 && (
          <div
            style={{
              marginTop: "8px",
              fontSize: "0.85rem",
            }}
          >
            {groups.map((group) => (
              <div key={group}>
                • {group}
              </div>
            ))}
          </div>
        )}

        {!occupied && (
          <div>
            🌱 {daysEmpty} Days Empty
          </div>
        )}
      </div>
    </div>
  );
}

function buildFieldMergeOptions(fields) {
  const findField = (keyword) =>
    fields.find((field) =>
      field.name.trim().toLowerCase().includes(keyword)
    );
  const paddock = findField("paddock");
  const pond = findField("pond");
  const south = findField("south");
  const north = findField("north");

  return [
    [paddock, pond],
    [paddock, south],
    [paddock, south, north],
    [paddock, pond, south, north],
  ]
    .filter((group) => group.every(Boolean))
    .map((group) => ({
      fields: group,
      label: group.map((field) => field.name).join(" + "),
    }));
}

function sameFieldNames(first, second) {
  if (first.length !== second.length) return false;
  const firstNames = new Set(first.map((name) => name.trim().toLowerCase()));
  return second.every((name) => firstNames.has(name.trim().toLowerCase()));
}

function summarizeFields(fields) {
  return {
    name: fields.map((field) => field.name).join(" + "),
    sheepCount: fields.reduce(
      (total, field) => total + (Number(field.sheepCount) || 0),
      0
    ),
    groups: [...new Set(fields.flatMap((field) => field.groups ?? []))],
    occupied: fields.some(
      (field) => field.occupied || Number(field.sheepCount) > 0
    ),
    daysEmpty: Math.min(
      ...fields.map((field) => Number(field.daysEmpty) || 0)
    ),
    size: fields.reduce((total, field) => total + (Number(field.size) || 0), 0),
  };
}

function HomeYardCard({ onOpenOutbuildings, buildingCount, sheepCount }) {
  return (
    <div
      onClick={() => onOpenOutbuildings?.()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenOutbuildings?.();
        }
      }}
      style={{
        background: "#607d8b",
        borderRadius: "20px",
        padding: "16px",
        color: "white",
        cursor: "pointer",
        boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
        }}
      >
        <strong>🏠 Home & Yard</strong>
        <span>▶</span>
      </div>
      <div style={{ fontSize: "0.85rem", marginTop: "4px" }}>
        {buildingCount} buildings · 🐑 {sheepCount}
      </div>
    </div>
  );
}

function GroupedFieldCard({ name, anchorName, height }) {
  return (
    <div
      style={{
        background: "#37474f",
        borderRadius: "20px",
        padding: "16px",
        color: "white",
        height,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
      }}
    >
      <strong>🌱 {name}</strong>
      <div style={{ fontSize: "0.85rem" }}>Included with {anchorName}</div>
    </div>
  );
}

const mergeButtonStyle = {
  background: "#263238",
  color: "white",
  border: "none",
  borderRadius: "8px",
  padding: "4px 10px",
  cursor: "pointer",
  fontSize: "0.75rem",
};
