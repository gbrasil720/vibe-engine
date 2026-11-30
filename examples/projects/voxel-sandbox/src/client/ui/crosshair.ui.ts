/** CONCEITUAL. */
import { definePrefab } from '@vibe-engine/engine';
import { UiAnchor, UiText } from '@vibe-engine/engine/ui';

export const crosshair = definePrefab('crosshair', () => [UiAnchor({ corner: 'center' }), UiText({ text: '+', size: 16, font: 'mono' })]);
