(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DatatypeA11y = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // Allow the first value plus up to 19 more. Only bars and lines accept padding.
  const CHART_PATTERN = /\{(?![ph]:0\d)([blph]):(-?\d{1,3}(?:,-?\d{1,3}){0,19})\}/g;
  const SINGLE_CHART_PATTERN = new RegExp('^\\s*' + CHART_PATTERN.source + '\\s*$');

  function parseChartExpression(expression) {
    if (typeof expression !== 'string') {
      return null;
    }
    const match = SINGLE_CHART_PATTERN.exec(expression);
    if (!match) {
      return null;
    }

    const type = match[1];
    const parts = match[2].split(',');
    const values = [];

    for (let i = 0; i < parts.length; i += 1) {
      const value = Number(parts[i]);
      if (!Number.isInteger(value) || value < -100 || value > 100) {
        return null;
      }
      values.push(value);
    }

    if ((type === 'p' || type === 'h') && (values.length !== 1 || parts[0].startsWith('-'))) {
      return null;
    }

    return { type, values, raw: expression.trim() };
  }

  function formatValues(values, unit) {
    if (!unit) {
      return values.join(', ');
    }
    return values.map(function (v) {
      return String(v) + unit;
    }).join(', ');
  }

  function formatChartLabel(expression, options) {
    const parsed = parseChartExpression(expression);
    if (!parsed) {
      return null;
    }

    const opts = options || {};
    const title = typeof opts.title === 'string' ? opts.title.trim() : '';
    const hasCustomUnit = opts.unit !== undefined && opts.unit !== null;
    const unit = hasCustomUnit ? String(opts.unit) : (parsed.type === 'p' || parsed.type === 'h' ? '%' : '');

    let body;
    if (parsed.type === 'h') {
      body = 'Progress bar, ' + parsed.values[0] + unit;
    } else if (parsed.type === 'p') {
      body = 'Pie chart, value is ' + parsed.values[0] + unit;
    } else if (parsed.type === 'b') {
      if (parsed.values.length === 1) {
        body = 'Bar chart, 1 column, value: ' + formatValues(parsed.values, unit);
      } else {
        body =
          'Bar chart, ' +
          parsed.values.length +
          ' columns, values from left to right: ' +
          formatValues(parsed.values, unit);
      }
    } else {
      if (parsed.values.length === 1) {
        body = 'Sparkline, 1 point, value: ' + formatValues(parsed.values, unit);
      } else {
        body =
          'Sparkline, ' +
          parsed.values.length +
          ' points, values from left to right: ' +
          formatValues(parsed.values, unit);
      }
    }

    return title ? title + ': ' + body : body;
  }

  function describeChartText(text, options) {
    if (typeof text !== 'string' || !text) {
      return null;
    }

    const regex = new RegExp(CHART_PATTERN.source, 'g');
    const labels = [];
    let match;

    while ((match = regex.exec(text)) !== null) {
      const label = formatChartLabel(match[0], options);
      if (label) {
        labels.push(label);
      }
    }

    return labels.length > 0 ? labels.join('; ') : null;
  }

  function enhanceChartElement(el, options) {
    if (!el || typeof el.getAttribute !== 'function' || typeof el.setAttribute !== 'function') {
      return null;
    }

    const opts = options || {};
    const existingLabel = el.getAttribute('aria-label');
    if (existingLabel && !opts.overwrite) {
      return null;
    }

    const label = describeChartText(el.textContent, opts);
    if (!label) {
      return null;
    }

    if (!el.getAttribute('role')) {
      el.setAttribute('role', 'img');
    }
    el.setAttribute('aria-label', label);
    return label;
  }

  function enhanceCharts(selector, root, options) {
    const sel = selector || '.chart, .datatype';
    const scope = root || (typeof document !== 'undefined' ? document : null);
    if (!scope || typeof scope.querySelectorAll !== 'function') {
      return [];
    }

    const elements = scope.querySelectorAll(sel);
    const enhanced = [];
    for (let i = 0; i < elements.length; i += 1) {
      if (enhanceChartElement(elements[i], options)) {
        enhanced.push(elements[i]);
      }
    }
    return enhanced;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderAccessibleChart(expression, className, options) {
    const label = formatChartLabel(expression, options);
    if (!label) {
      return escapeHtml(expression == null ? '' : String(expression));
    }
    const cls = className === undefined || className === null ? 'chart' : String(className);
    return (
      '<span class="' +
      escapeHtml(cls) +
      '" role="img" aria-label="' +
      escapeHtml(label) +
      '">' +
      escapeHtml(expression.trim()) +
      '</span>'
    );
  }

  return {
    CHART_PATTERN: CHART_PATTERN,
    formatChartLabel: formatChartLabel,
    describeChartText: describeChartText,
    enhanceChartElement: enhanceChartElement,
    enhanceCharts: enhanceCharts,
    renderAccessibleChart: renderAccessibleChart,
  };
});
