import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "ccf_privacy_mode";

// Matches values containing currency symbols ($1,250,000, -$450, $50k, CA$120, etc.)
const CURRENCY_TEXT_RE =
  /[$€£¥]\s*-?[\d,]+(?:\.\d+)?[kKmMbB]?|\b(?:CA\$|US\$|CAD|USD|EUR|GBP)\s*[-+]?[\d,]+(?:\.\d+)?[kKmMbB]?/;

// Matches standalone comma-formatted financial numbers (e.g. 1,250,000 or -45,200.50)
// without matching plain years like "2026" or ages like "42".
const COMMA_NUMBER_ONLY_RE =
  /^[-+]?\s*\d{1,3}(?:,\d{3})+(?:\.\d+)?(?:\s*\/\s*(?:yr|mo|wk|day|y))?$/;

const SKIP_TAGS = new Set([
  "SCRIPT",
  "STYLE",
  "NOSCRIPT",
  "TITLE",
  "META",
  "LINK",
  "HEAD",
  "OPTION",
]);
const ATTR_NAME = "data-privacy-blur";

function isSensitiveText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 140) return false;
  return CURRENCY_TEXT_RE.test(trimmed) || COMMA_NUMBER_ONLY_RE.test(trimmed);
}

function shouldSkipElement(el: Element): boolean {
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.hasAttribute("data-no-privacy")) return true;
  if (el.closest('[data-no-privacy="true"]')) return true;
  if (el.closest("nav")) return true;
  if (el.tagName === "H1" || el.tagName === "H2" || el.tagName === "H3")
    return true;
  return false;
}

function hasDirectSensitiveTextNode(el: Element): boolean {
  for (let i = 0; i < el.childNodes.length; i += 1) {
    const node = el.childNodes[i];
    if (
      node.nodeType === Node.TEXT_NODE &&
      node.nodeValue &&
      isSensitiveText(node.nodeValue)
    ) {
      return true;
    }
  }
  return false;
}

function markPrivacyElements(root: ParentNode) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const toMark = new Set<Element>();

  let current = walker.nextNode();
  while (current) {
    const parent = current.parentElement;
    if (
      parent &&
      current.nodeValue &&
      isSensitiveText(current.nodeValue) &&
      !shouldSkipElement(parent)
    ) {
      toMark.add(parent);
    }
    current = walker.nextNode();
  }

  // Apply attribute without altering DOM tree structure (safe for React reconciliation)
  toMark.forEach((el) => {
    if (el.getAttribute(ATTR_NAME) !== "1") {
      el.setAttribute(ATTR_NAME, "1");
    }
  });

  // Remove stale attributes from elements whose text no longer contains sensitive values
  const existing = root.querySelectorAll?.(`[${ATTR_NAME}="1"]`);
  if (existing) {
    existing.forEach((el) => {
      if (!toMark.has(el) && !hasDirectSensitiveTextNode(el)) {
        el.removeAttribute(ATTR_NAME);
      }
    });
  }
}

function clearPrivacyAttributes() {
  const els = document.querySelectorAll(`[${ATTR_NAME}]`);
  els.forEach((el) => {
    el.removeAttribute(ATTR_NAME);
  });
}

export function usePrivacyMode() {
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (!privacyMode) {
      html.classList.remove("privacy-mode");
      clearPrivacyAttributes();
      return;
    }

    html.classList.add("privacy-mode");
    markPrivacyElements(document.body);

    let rafId = 0;
    const scheduleScan = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (document.documentElement.classList.contains("privacy-mode")) {
          markPrivacyElements(document.body);
        }
      });
    };

    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [privacyMode]);

  return { privacyMode, togglePrivacyMode };
}
