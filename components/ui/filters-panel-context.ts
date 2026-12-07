'use client';

import * as React from 'react';

/**
 * True inside the More Filters panel (FiltersPopup). Dropdowns there open a
 * list exactly as wide as their field, so a list from the right-hand column
 * never runs past the panel's edge; a long option is cut with "…" and shown in
 * full on hover. Outside the panel lists keep growing to fit their options.
 */
export const FiltersPanelContext = React.createContext(false);

export const useInFiltersPanel = () => React.useContext(FiltersPanelContext);
