const INDIAN_PLATE_RE = /^[A-Z]{2}\d{2}[A-Z]{1,3}\d{4}$/;
const VIN_17_RE = /^(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{17}$/;
const DMY_RE = /^(\d{2})([-/.])(\d{2})\2(\d{4})$/;
const YMD_RE = /^(\d{4})([-/.])(\d{2})\2(\d{2})$/;

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function validateDate(raw) {
  const s = raw.trim();
  const dmy = DMY_RE.exec(s);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[3]);
    const year = Number(dmy[4]);
    return isValidCalendarDate(year, month, day)
      ? null
      : "Invalid calendar date (expected DD-MM-YYYY)";
  }
  const ymd = YMD_RE.exec(s);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[3]);
    const day = Number(ymd[4]);
    return isValidCalendarDate(year, month, day)
      ? null
      : "Invalid calendar date (expected YYYY-MM-DD)";
  }
  return "Expected date format DD-MM-YYYY";
}

function buildColumnRule(colName, patternLabel = "") {
  const low = (colName || "").toLowerCase();
  const pat = (patternLabel || "").toLowerCase();

  // Chassis / VIN
  if (low.includes("chassis") || /\bvin\b/.test(low) || pat.includes("17-char alphanumeric")) {
    return {
      isUniqueId: true,
      validate(val) {
        const cleaned = val.trim().toUpperCase();
        if (!VIN_17_RE.test(cleaned)) {
          return `Chassis No should be 17 alphanumeric chars (got ${cleaned.length})`;
        }
        return null;
      },
    };
  }

  // Indian vehicle registration number
  if (
    low.includes("regn no") ||
    low.includes("reg no") ||
    low.includes("registration no") ||
    low.includes("vehicle no") ||
    pat.includes("vehicle regn")
  ) {
    return {
      isUniqueId: true,
      validate(val) {
        const cleaned = val.trim().toUpperCase().replace(/\s+/g, "");
        if (!INDIAN_PLATE_RE.test(cleaned)) {
          return "Expected Indian vehicle plate format (e.g. TG08BH9739)";
        }
        return null;
      },
    };
  }

  // Date fields
  if (low.includes("date") || low.includes("validity") || pat.startsWith("date (")) {
    return {
      isUniqueId: false,
      validate: validateDate,
    };
  }

  // Engine / Motor number or learned fixed-length alphanumeric code
  const alnumMatch = /(\d+)-char alphanumeric/.exec(pat);
  if (low.includes("engine") || low.includes("motor") || alnumMatch) {
    const expectedLen = alnumMatch ? Number(alnumMatch[1]) : null;
    return {
      isUniqueId: low.includes("engine") || low.includes("motor") || (expectedLen !== null && expectedLen >= 10),
      validate(val) {
        const cleaned = val.trim().toUpperCase();
        if (!/^[A-Z0-9]+$/.test(cleaned) || !/\d/.test(cleaned)) {
          return "Expected alphanumeric code containing digits";
        }
        if (expectedLen && cleaned.length !== expectedLen) {
          return `Expected ${expectedLen} characters (got ${cleaned.length})`;
        }
        if (!expectedLen && cleaned.length < 6) {
          return `Looks too short (got ${cleaned.length} chars)`;
        }
        return null;
      },
    };
  }

  return {
    isUniqueId: false,
    validate: () => null,
  };
}

export function analyzeRows(columns = [], rows = [], templateInfo = []) {
  const patternByField = {};
  (templateInfo || []).forEach((item) => {
    if (item?.field && item?.pattern) {
      patternByField[item.field] = item.pattern;
    }
  });

  const colRules = columns.map((col, idx) =>
    idx === 0 ? { isUniqueId: false, validate: () => null } : buildColumnRule(col, patternByField[col])
  );

  // Build duplicate maps for unique ID columns.
  const dupValuesByCol = colRules.map(() => new Map());
  rows.forEach((row) => {
    colRules.forEach((rule, cIdx) => {
      if (!rule.isUniqueId) return;
      const raw = String(row[cIdx] ?? "").trim();
      if (!raw) return;
      const norm = raw.toUpperCase().replace(/\s+/g, "");
      const map = dupValuesByCol[cIdx];
      map.set(norm, (map.get(norm) || 0) + 1);
    });
  });

  const cellIssues = {};
  const rowFlags = rows.map(() => ({
    hasMissing: false,
    hasInvalid: false,
    hasDuplicate: false,
  }));

  let missingCells = 0;
  let invalidCells = 0;
  let duplicateCells = 0;

  rows.forEach((row, rIdx) => {
    for (let cIdx = 1; cIdx < columns.length; cIdx += 1) {
      const raw = String(row[cIdx] ?? "").trim();
      const key = `${rIdx}:${cIdx}`;
      const issues = [];

      if (!raw) {
        issues.push({ kind: "missing", message: "Missing value — click to enter" });
        rowFlags[rIdx].hasMissing = true;
        missingCells += 1;
      } else {
        const invalidMsg = colRules[cIdx].validate(raw);
        if (invalidMsg) {
          issues.push({ kind: "invalid", message: invalidMsg });
          rowFlags[rIdx].hasInvalid = true;
          invalidCells += 1;
        }
        if (colRules[cIdx].isUniqueId) {
          const norm = raw.toUpperCase().replace(/\s+/g, "");
          const count = dupValuesByCol[cIdx].get(norm) || 0;
          if (count > 1) {
            issues.push({ kind: "duplicate", message: `Duplicate value (appears ${count} times)` });
            rowFlags[rIdx].hasDuplicate = true;
            duplicateCells += 1;
          }
        }
      }

      if (issues.length > 0) {
        cellIssues[key] = issues;
      }
    }
  });

  const issueRows = rowFlags.filter((f) => f.hasMissing || f.hasInvalid || f.hasDuplicate).length;
  const missingOrInvalidRows = rowFlags.filter((f) => f.hasMissing || f.hasInvalid).length;
  const duplicateRows = rowFlags.filter((f) => f.hasDuplicate).length;

  return {
    cellIssues,
    rowFlags,
    counts: {
      total: rows.length,
      missingCells,
      invalidCells,
      duplicateCells,
      issueRows,
      missingOrInvalidRows,
      duplicateRows,
    },
  };
}
