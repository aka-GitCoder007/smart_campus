import { themeService, THEME_MODES } from '../services/themeService.js';

/**
 * Reusable Chart.js Wrapper with Responsive Scaling, Clean Lifecycle,
 * and Live Theme Synchronization (Campus Daylight / Campus Midnight).
 */
const activeCharts = new Map();

function getThemeChartPalette() {
  const isDark = themeService.getResolvedTheme() === THEME_MODES.DARK;
  return {
    textColor: isDark ? '#94A3B8' : '#64748B',
    gridColor: isDark ? '#263349' : '#E2E8F0',
    tooltipBg: isDark ? '#1C2940' : '#0F172A',
    tooltipTitle: '#F8FAFC',
    tooltipBody: '#E2E8F0',
    tooltipBorder: isDark ? '#364766' : '#1E293B'
  };
}

function applyThemeToChartOptions(options, palette) {
  if (!options) return;
  if (options.plugins?.legend?.labels) {
    options.plugins.legend.labels.color = palette.textColor;
  }
  if (options.plugins?.tooltip) {
    options.plugins.tooltip.backgroundColor = palette.tooltipBg;
    options.plugins.tooltip.titleColor = palette.tooltipTitle;
    options.plugins.tooltip.bodyColor = palette.tooltipBody;
    options.plugins.tooltip.borderColor = palette.tooltipBorder;
    options.plugins.tooltip.borderWidth = 1;
  }
  if (options.scales) {
    for (const scale of Object.values(options.scales)) {
      if (!scale) continue;
      if (!scale.ticks) scale.ticks = {};
      scale.ticks.color = palette.textColor;
      if (scale.grid && scale.grid.display !== false) {
        scale.grid.color = palette.gridColor;
      }
    }
  }
}

// Keep existing charts synchronized on theme switches without destroying filters
themeService.subscribe(() => {
  const palette = getThemeChartPalette();
  for (const chart of activeCharts.values()) {
    applyThemeToChartOptions(chart.options, palette);
    chart.update('none');
  }
});

export function renderChart(canvasId, config) {
  const canvas = document.getElementById(canvasId);
  if (!canvas || !window.Chart) return null;

  if (activeCharts.has(canvasId)) {
    activeCharts.get(canvasId).destroy();
    activeCharts.delete(canvasId);
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    document.documentElement.classList.contains('a11y-reduced-motion');
  const palette = getThemeChartPalette();

  const mergedOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: reducedMotion ? false : { duration: 300 },
    ...(config.options || {}),
    plugins: {
      legend: {
        labels: {
          font: { family: "'Inter', sans-serif", size: 12 },
          color: palette.textColor,
          usePointStyle: true
        }
      },
      tooltip: {
        backgroundColor: palette.tooltipBg,
        titleColor: palette.tooltipTitle,
        bodyColor: palette.tooltipBody,
        borderColor: palette.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8
      },
      ...(config.options?.plugins || {})
    }
  };

  applyThemeToChartOptions(mergedOptions, palette);

  const chart = new window.Chart(canvas.getContext('2d'), {
    ...config,
    options: mergedOptions
  });

  activeCharts.set(canvasId, chart);
  return chart;
}

export function destroyAllCharts() {
  for (const chart of activeCharts.values()) {
    chart.destroy();
  }
  activeCharts.clear();
}
