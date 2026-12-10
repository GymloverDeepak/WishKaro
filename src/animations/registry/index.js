import { balloons } from '../balloons'
import { butterflies } from '../butterflies'
import { clouds } from '../clouds'
import { createCelebrationScene } from '../core/celebrationScene'
import { EFFECTS } from '../core/effects'
import { fireworks } from '../fireworks'
import { goldenGlitter } from '../goldenGlitter'
import { nature } from '../nature'
import { neonLights } from '../neonLights'
import { romanticHearts } from '../romanticHearts'

/**
 * Animation catalogue: categories → visual styles → compatible effects.
 *
 * Each category lives in its own module and exports its style definitions
 * (particle systems + optional text hooks). Adding a style = adding one
 * definition to a category module; the engine, effects and editor pick it
 * up from here automatically.
 */

export { EFFECTS }

const CATEGORY_MODULES = [fireworks, balloons, clouds, nature, goldenGlitter, neonLights, romanticHearts, butterflies]

export const CATEGORIES = Object.freeze(
  CATEGORY_MODULES.map((category) =>
    Object.freeze({
      id: category.id,
      name: category.name,
      styles: Object.freeze(
        category.styles.map((definition) =>
          Object.freeze({
            id: definition.id,
            name: definition.name,
            effects: Object.freeze([...definition.effects]),
            definition,
            /** @param {Omit<Parameters<typeof createCelebrationScene>[0], 'styleDef'>} options */
            createScene: (options) => createCelebrationScene({ styleDef: definition, ...options }),
          }),
        ),
      ),
    }),
  ),
)

export const getCategory = (categoryId) => CATEGORIES.find((c) => c.id === categoryId) ?? null

export const getStyle = (categoryId, styleId) => getCategory(categoryId)?.styles.find((s) => s.id === styleId) ?? null

export const getEffect = (effectId) => EFFECTS.find((e) => e.id === effectId) ?? null

/** Effects compatible with a style, in the style's preferred order. */
export const getCompatibleEffects = (categoryId, styleId) =>
  (getStyle(categoryId, styleId)?.effects ?? []).map(getEffect).filter(Boolean)

/** Every valid (category, style, effect) combination. */
export const allCombinations = () =>
  CATEGORIES.flatMap((category) =>
    category.styles.flatMap((style) => style.effects.map((effectId) => ({ categoryId: category.id, styleId: style.id, effectId }))),
  )
