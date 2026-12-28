'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  CHART_PATTERN,
  formatChartLabel,
  describeChartText,
  enhanceChartElement,
  enhanceCharts,
  renderAccessibleChart,
} = require('../docs/datatype-a11y.js');

test('formatChartLabel formats bar charts', () => {
  assert.equal(
    formatChartLabel('{b:30,70,50,90}'),
    'Bar chart, 4 columns, values from left to right: 30, 70, 50, 90'
  );
  assert.equal(
    formatChartLabel('{b:50}'),
    'Bar chart, 1 column, value: 50'
  );
  assert.equal(
    formatChartLabel('{b:0,100}'),
    'Bar chart, 2 columns, values from left to right: 0, 100'
  );
});

test('formatChartLabel formats sparklines', () => {
  assert.equal(
    formatChartLabel('{l:10,50,30,80,20}'),
    'Sparkline, 5 points, values from left to right: 10, 50, 30, 80, 20'
  );
  assert.equal(
    formatChartLabel('{l:42}'),
    'Sparkline, 1 point, value: 42'
  );
});

test('signed bars and sparklines retain negative values in accessible labels', () => {
  assert.equal(
    describeChartText('{b:-100,0,100} {l:10,-5}'),
    'Bar chart, 3 columns, values from left to right: -100, 0, 100; ' +
      'Sparkline, 2 points, values from left to right: 10, -5'
  );
});

test('padded values and negative zero have the same labels as plain integers', () => {
  for (const type of ['b', 'l']) {
    assert.equal(
      formatChartLabel('{' + type + ':-05,-000,010}'),
      formatChartLabel('{' + type + ':-5,0,10}')
    );
  }
});

test('formatChartLabel formats pie charts', () => {
  assert.equal(formatChartLabel('{p:65}'), 'Pie chart, value is 65%');
  assert.equal(formatChartLabel('{p:0}'), 'Pie chart, value is 0%');
  assert.equal(formatChartLabel('{p:100}'), 'Pie chart, value is 100%');
});

test('formatChartLabel supports title and unit options and whitespace trimming', () => {
  assert.equal(
    formatChartLabel('{b:30,70}', { title: 'Q1 sales' }),
    'Q1 sales: Bar chart, 2 columns, values from left to right: 30, 70'
  );
  assert.equal(
    formatChartLabel('{p:65}', { unit: '' }),
    'Pie chart, value is 65'
  );
  assert.equal(
    formatChartLabel('{b:12,34}', { unit: 'ms' }),
    'Bar chart, 2 columns, values from left to right: 12ms, 34ms'
  );
  assert.equal(
    formatChartLabel('{l:12,34}', { unit: 'ms' }),
    'Sparkline, 2 points, values from left to right: 12ms, 34ms'
  );
  assert.equal(formatChartLabel('  {p:65}  '), 'Pie chart, value is 65%');
});

test('bars and sparklines accept 20 values and reject a 21st value', () => {
  for (const type of ['b', 'l']) {
    const valid = '{' + type + ':' + '100,'.repeat(19) + '-1}';
    const invalid = '{' + type + ':' + '100,'.repeat(20) + '-1}';
    assert.match(formatChartLabel(valid), /20 (columns|points), .*100, -1$/);
    assert.equal(formatChartLabel(invalid), null);
    assert.equal(renderAccessibleChart(invalid), invalid);
    assert.deepEqual((invalid + ' ' + valid).match(CHART_PATTERN), [valid]);
    assert.equal(describeChartText(invalid + ' ' + valid), formatChartLabel(valid));
  }
});

test('pie charts require an unpadded percentage, including zero', () => {
  for (const value of ['00', '05', '000', '005', '050']) {
    const expression = '{p:' + value + '}';
    assert.equal(formatChartLabel(expression), null);
    assert.equal(expression.match(CHART_PATTERN), null);
    assert.equal(renderAccessibleChart(expression), expression);
    assert.equal(enhanceChartElement(createMockElement(expression)), null);
  }
  for (let value = 0; value <= 100; value++) {
    assert.equal(formatChartLabel('{p:' + value + '}'), 'Pie chart, value is ' + value + '%');
  }
});

test('formatChartLabel rejects invalid expressions with null', () => {
  const invalid = [
    '',
    null,
    undefined,
    'hello',
    '{b:}',
    '{p:10,20}',
    '{b:101}',
    '{p:101}',
    '{x:50}',
    '{b:-101,10}',
    '{b:-0005,10}',
    '{l:0000,1}',
    '{p:-1}',
    '{b:10,}',
    '{b:10,abc}',
    '{b:10',
  ];
  for (const input of invalid) {
    assert.equal(formatChartLabel(input), null, `Expected null for ${String(input)}`);
  }
});

test('describeChartText formats single, multiple, and empty chart strings', () => {
  assert.equal(
    describeChartText('{b:30,70,50,90}'),
    'Bar chart, 4 columns, values from left to right: 30, 70, 50, 90'
  );
  assert.equal(
    describeChartText('{b:30,70,20,90}   {l:20,50,30,80,10}   {p:65}'),
    'Bar chart, 4 columns, values from left to right: 30, 70, 20, 90; Sparkline, 5 points, values from left to right: 20, 50, 30, 80, 10; Pie chart, value is 65%'
  );
  assert.equal(describeChartText('No chart syntax here'), null);
});

function createMockElement(textContent, initialAttrs = {}) {
  const attrs = { ...initialAttrs };
  return {
    textContent,
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
    },
    setAttribute(name, value) {
      attrs[name] = String(value);
    },
  };
}

test('enhanceChartElement adds role and aria-label and respects existing labels', () => {
  const el = createMockElement('{b:30,70,50,90}');
  const label = enhanceChartElement(el);
  assert.equal(label, 'Bar chart, 4 columns, values from left to right: 30, 70, 50, 90');
  assert.equal(el.getAttribute('role'), 'img');
  assert.equal(el.getAttribute('aria-label'), label);

  const prelabeled = createMockElement('{p:75}', { 'aria-label': 'Custom label' });
  enhanceChartElement(prelabeled);
  assert.equal(prelabeled.getAttribute('aria-label'), 'Custom label');

  enhanceChartElement(prelabeled, { overwrite: true });
  assert.equal(prelabeled.getAttribute('aria-label'), 'Pie chart, value is 75%');
  assert.equal(prelabeled.getAttribute('role'), 'img');

  const plain = createMockElement('Plain text');
  assert.equal(enhanceChartElement(plain), null);
  assert.equal(plain.getAttribute('role'), null);
  assert.equal(plain.getAttribute('aria-label'), null);
});

test('enhanceCharts enhances matching elements in root', () => {
  const c1 = createMockElement('{p:40}');
  const c2 = createMockElement('Not a chart');
  const c3 = createMockElement('{l:10,20,30}');
  const root = {
    querySelectorAll(selector) {
      assert.equal(selector, '.chart');
      return [c1, c2, c3];
    },
  };

  const enhanced = enhanceCharts('.chart', root);
  assert.deepEqual(enhanced, [c1, c3]);
  assert.equal(c1.getAttribute('aria-label'), 'Pie chart, value is 40%');
  assert.equal(c3.getAttribute('aria-label'), 'Sparkline, 3 points, values from left to right: 10, 20, 30');
  assert.equal(c2.getAttribute('aria-label'), null);
});

test('renderAccessibleChart renders accessible span HTML and escapes special chars', () => {
  assert.equal(
    renderAccessibleChart('{b:30,70,50,90}'),
    '<span class="chart" role="img" aria-label="Bar chart, 4 columns, values from left to right: 30, 70, 50, 90">{b:30,70,50,90}</span>'
  );
  assert.equal(
    renderAccessibleChart('{p:65}', 'my-chart "x"', { title: 'A & B <test>' }),
    '<span class="my-chart &quot;x&quot;" role="img" aria-label="A &amp; B &lt;test&gt;: Pie chart, value is 65%">{p:65}</span>'
  );
  assert.equal(
    renderAccessibleChart('<script>alert(1)</script>'),
    '&lt;script&gt;alert(1)&lt;/script&gt;'
  );
});

test('progress bars describe a single percentage', () => {
  assert.equal(describeChartText('Done {h:65}'), 'Progress bar, 65%');
  assert.equal(formatChartLabel('{h:0}'), 'Progress bar, 0%');
  assert.equal(formatChartLabel('{h:100}'), 'Progress bar, 100%');
  assert.equal(formatChartLabel('{h:1,2}'), null);
  assert.equal(formatChartLabel('{h:101}'), null);
});
