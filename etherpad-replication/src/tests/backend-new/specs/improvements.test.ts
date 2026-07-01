'use strict';
import {describe, it, expect} from 'vitest';
import {
  SYSTEM_AUTHOR_ID, HEX_COLOR_RE, isValidHexColor,
  isInt, checkValidRev, assertRevInRange, safeDecodeURIComponent,
} from '../../../node/improvements';
import * as barrel from '../../../node/improvements';

describe('improvements/constants', () => {
  it('SYSTEM_AUTHOR_ID matches canonical value', () => {
    expect(SYSTEM_AUTHOR_ID).toBe('a.etherpad-system');
  });
  it('SYSTEM_AUTHOR_ID is a non-empty string', () => {
    expect(typeof SYSTEM_AUTHOR_ID).toBe('string');
    expect(SYSTEM_AUTHOR_ID.length).toBeGreaterThan(0);
  });
});

describe('improvements/validators — isValidHexColor', () => {
  it('accepts 6-digit hex colours', () => {
    expect(isValidHexColor('#FF0000')).toBe(true);
    expect(isValidHexColor('#00ff00')).toBe(true);
  });
  it('accepts 3-digit hex colours', () => {
    expect(isValidHexColor('#FFF')).toBe(true);
  });
  it('rejects missing #', () => {
    expect(isValidHexColor('FF0000')).toBe(false);
  });
  it('rejects invalid hex digits', () => {
    expect(isValidHexColor('#GGGGGG')).toBe(false);
  });
  it('rejects wrong lengths', () => {
    expect(isValidHexColor('#12')).toBe(false);
    expect(isValidHexColor('#1234567')).toBe(false);
  });
  it('rejects non-string inputs', () => {
    // @ts-expect-error — bad input
    expect(isValidHexColor(null)).toBe(false);
    // @ts-expect-error — bad input
    expect(isValidHexColor(123)).toBe(false);
  });
  it('HEX_COLOR_RE is a RegExp', () => {
    expect(HEX_COLOR_RE).toBeInstanceOf(RegExp);
  });
});

// ── validators/isInt ───────────────────────────────────────────────────────

describe('improvements/validators -- isInt', () => {
  it('returns true for integer numbers', () => {
    expect(isInt(0)).toBe(true);
    expect(isInt(1)).toBe(true);
    expect(isInt(1000000)).toBe(true);
  });

  it('returns false for floating-point numbers', () => {
    expect(isInt(1.5)).toBe(false);
    expect(isInt(0.1)).toBe(false);
    expect(isInt(-0.5)).toBe(false);
  });

  it('returns false for NaN', () => {
    expect(isInt(NaN)).toBe(false);
  });
});

// ── validators/checkValidRev ───────────────────────────────────────────────

describe('improvements/validators -- checkValidRev', () => {
  it('returns the revision number unchanged for valid integers', () => {
    expect(checkValidRev(0)).toBe(0);
    expect(checkValidRev(1)).toBe(1);
    expect(checkValidRev(999)).toBe(999);
  });

  it('parses a valid numeric string and returns its number value', () => {
    expect(checkValidRev('42')).toBe(42);
    expect(checkValidRev('0')).toBe(0);
  });

  it('throws for NaN input (non-numeric string)', () => {
    expect(() => checkValidRev('abc')).toThrow(/not a number/);
  });

  it('throws for negative revision numbers', () => {
    expect(() => checkValidRev(-1)).toThrow(/negative/);
    expect(() => checkValidRev('-5')).toThrow(/negative/);
  });

  it('throws for float revision numbers passed as numbers', () => {
    expect(() => checkValidRev(1.5)).toThrow(/float/);
  });

  it('parses a float-looking string via parseInt (preserves original behaviour)', () => {
    // The original checkValidRev runs parseInt(rev, 10) on string input, so
    // '1.5' becomes the integer 1 and is accepted. This asserts the refactor
    // preserves that exact (slightly surprising) behaviour.
    expect(checkValidRev('1.5')).toBe(1);
  });

  it('error name is "apierror" (CustomError type)', () => {
    try {
      checkValidRev(-1);
      expect.fail('should have thrown');
    } catch (err: any) {
      expect(err.name).toBe('apierror');
    }
  });
});

// ── validators/assertRevInRange ────────────────────────────────────────────

describe('improvements/validators -- assertRevInRange', () => {
  it('does not throw when rev === headRev', () => {
    expect(() => assertRevInRange(5, 5)).not.toThrow();
  });

  it('does not throw when rev < headRev', () => {
    expect(() => assertRevInRange(0, 100)).not.toThrow();
    expect(() => assertRevInRange(3, 10)).not.toThrow();
  });

  it('throws when rev > headRev', () => {
    expect(() => assertRevInRange(10, 5)).toThrow(/head revision/);
  });

  it('error name is "apierror" for out-of-range revisions', () => {
    try {
      assertRevInRange(100, 50);
      expect.fail('should have thrown');
    } catch (err: any) {
      expect(err.name).toBe('apierror');
    }
  });
});

// ── validators/isValidHexColor and HEX_COLOR_RE ───────────────────────────

describe('improvements/validators -- isValidHexColor and HEX_COLOR_RE', () => {
  it('accepts 6-digit hex colours (mixed case)', () => {
    expect(isValidHexColor('#FFFFFF')).toBe(true);
    expect(isValidHexColor('#000000')).toBe(true);
    expect(isValidHexColor('#aAbBcC')).toBe(true);
  });

  it('accepts 3-digit hex colours', () => {
    expect(isValidHexColor('#FFF')).toBe(true);
    expect(isValidHexColor('#000')).toBe(true);
    expect(isValidHexColor('#abc')).toBe(true);
  });

  it('rejects strings without a leading #', () => {
    expect(isValidHexColor('FFFFFF')).toBe(false);
    expect(isValidHexColor('fff')).toBe(false);
  });

  it('rejects hex strings of the wrong length', () => {
    expect(isValidHexColor('#FF')).toBe(false);
    expect(isValidHexColor('#FFFF')).toBe(false);
    expect(isValidHexColor('#FFFFFFF')).toBe(false);
  });

  it('rejects non-hex characters after #', () => {
    expect(isValidHexColor('#GGGGGG')).toBe(false);
    expect(isValidHexColor('#12345Z')).toBe(false);
  });

  it('rejects empty string and non-string input', () => {
    expect(isValidHexColor('')).toBe(false);
    expect(isValidHexColor(null as any)).toBe(false);
    expect(isValidHexColor(undefined as any)).toBe(false);
    expect(isValidHexColor(42 as any)).toBe(false);
  });

  it('HEX_COLOR_RE matches exactly what isValidHexColor accepts', () => {
    const samples = ['#FFFFFF', '#000', '#aAbBcC', '#abc', 'FFFFFF', '#FF', '#GGGGGG', ''];
    for (const s of samples) {
      expect(HEX_COLOR_RE.test(s)).toBe(isValidHexColor(s));
    }
  });
});

// ── sanitizers/safeDecodeURIComponent ──────────────────────────────────────

describe('improvements/sanitizers -- safeDecodeURIComponent', () => {
  it('decodes well-formed percent-encoded strings', () => {
    expect(safeDecodeURIComponent('hello%20world')).toBe('hello world');
    expect(safeDecodeURIComponent('%E2%9C%93')).toBe('✓');
  });

  it('returns the input unchanged when nothing to decode', () => {
    expect(safeDecodeURIComponent('plain')).toBe('plain');
  });

  it('returns null for malformed percent-escapes', () => {
    expect(safeDecodeURIComponent('%ZZ')).toBeNull();
    expect(safeDecodeURIComponent('%E0%A4%')).toBeNull();
  });

  it('returns null for non-string inputs', () => {
    expect(safeDecodeURIComponent(null)).toBeNull();
    expect(safeDecodeURIComponent(undefined)).toBeNull();
    expect(safeDecodeURIComponent(42)).toBeNull();
  });

  it('returns empty string for empty input', () => {
    expect(safeDecodeURIComponent('')).toBe('');
  });
});

// ── backwards-compat: checkValidRev wrapper ───────────────────────────────

describe('improvements -- backwards-compat re-export via checkValidRev.ts', () => {
  it('re-exported functions match canonical implementations', async () => {
    // checkValidRev.ts is a `module.exports = …` CommonJS shim with no typed
    // exports, so access it as `any` (the same approach used by the shim
    // backwards-compatibility block further down this file).
    const w = await import('../../../node/utils/checkValidRev') as any;
    expect(w.checkValidRev(5)).toBe(5);
    expect(w.isInt(3)).toBe(true);
    expect(w.isInt(3.5)).toBe(false);
    expect(() => w.checkValidRev(-1)).toThrow();
  });
});

// ── sanitizers/safeDecodeURIComponent ────────────────────────────────────

describe('improvements/sanitizers -- safeDecodeURIComponent', () => {
  it('decodes a well-formed percent-encoded string', () => {
    expect(safeDecodeURIComponent('hello%20world')).toBe('hello world');
    expect(safeDecodeURIComponent('caf%C3%A9')).toBe('caf\u00e9');
  });

  it('returns the string unchanged when there are no percent-escapes', () => {
    expect(safeDecodeURIComponent('plaintext')).toBe('plaintext');
    expect(safeDecodeURIComponent('')).toBe('');
  });

  it('returns null for malformed percent sequences (URIError path)', () => {
    expect(safeDecodeURIComponent('%ZZ')).toBeNull();
    expect(safeDecodeURIComponent('%GG')).toBeNull();
    expect(safeDecodeURIComponent('bad%2')).toBeNull();
  });

  it('returns null when called with a non-string value', () => {
    expect(safeDecodeURIComponent(null)).toBeNull();
    expect(safeDecodeURIComponent(undefined)).toBeNull();
    expect(safeDecodeURIComponent(42)).toBeNull();
    expect(safeDecodeURIComponent({})).toBeNull();
  });
});

// ── barrel (index.ts) re-exports ──────────────────────────────────────────

describe('improvements/index (barrel re-exports)', () => {
  it('exports SYSTEM_AUTHOR_ID', () => {
    expect(barrel.SYSTEM_AUTHOR_ID).toBe(SYSTEM_AUTHOR_ID);
  });

  it('exports HEX_COLOR_RE', () => {
    expect(barrel.HEX_COLOR_RE).toBe(HEX_COLOR_RE);
  });

  it('exports isValidHexColor as a function', () => {
    expect(typeof barrel.isValidHexColor).toBe('function');
    expect(barrel.isValidHexColor('#FFF')).toBe(true);
  });

  it('exports isInt as a function', () => {
    expect(typeof barrel.isInt).toBe('function');
    expect(barrel.isInt(3)).toBe(true);
  });

  it('exports checkValidRev as a function', () => {
    expect(typeof barrel.checkValidRev).toBe('function');
    expect(barrel.checkValidRev(7)).toBe(7);
  });

  it('exports assertRevInRange as a function', () => {
    expect(typeof barrel.assertRevInRange).toBe('function');
    expect(() => barrel.assertRevInRange(5, 5)).not.toThrow();
  });

  it('exports safeDecodeURIComponent as a function', () => {
    expect(typeof barrel.safeDecodeURIComponent).toBe('function');
    expect(barrel.safeDecodeURIComponent('hi')).toBe('hi');
  });
});

// ── backwards-compatibility shim (checkValidRev.ts) ─────────────────────

describe('utils/checkValidRev shim -- backwards compatibility', () => {
  it('loads without error and exports isInt and checkValidRev', async () => {
    const mod = await import('../../../node/utils/checkValidRev');
    const shimIsInt = (mod as any).isInt ?? (mod as any).default?.isInt;
    const shimCheckValidRev = (mod as any).checkValidRev ?? (mod as any).default?.checkValidRev;
    expect(typeof shimIsInt).toBe('function');
    expect(typeof shimCheckValidRev).toBe('function');
  });

  it('shim isInt behaves identically to the canonical implementation', async () => {
    const mod = await import('../../../node/utils/checkValidRev');
    const fn = (mod as any).isInt ?? (mod as any).default?.isInt;
    expect(fn(1)).toBe(true);
    expect(fn(1.5)).toBe(false);
    expect(fn(NaN)).toBe(false);
  });

  it('shim checkValidRev accepts valid values', async () => {
    const mod = await import('../../../node/utils/checkValidRev');
    const fn = (mod as any).checkValidRev ?? (mod as any).default?.checkValidRev;
    expect(fn(5)).toBe(5);
    expect(fn('10')).toBe(10);
  });

  it('shim checkValidRev throws on invalid values', async () => {
    const mod = await import('../../../node/utils/checkValidRev');
    const fn = (mod as any).checkValidRev ?? (mod as any).default?.checkValidRev;
    expect(() => fn(-1)).toThrow();
    expect(() => fn('abc')).toThrow();
  });
});
