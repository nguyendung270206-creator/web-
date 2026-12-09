// A single local SVG sprite keeps action icons consistent across all screens.
export const icon = name => `<svg class="icon" aria-hidden="true" focusable="false"><use href="/assets/icons.svg#${name}"></use></svg>`;
