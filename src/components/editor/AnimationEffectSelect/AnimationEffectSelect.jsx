import { useMemo } from 'react'
import { getCompatibleEffects, getStyle } from '@/animations'
import { Select } from '@/components/ui/Select'

/**
 * Only effects compatible with the selected visual style are offered.
 * @param {{ categoryId: string, styleId: string, value: string, onChange: (effectId: string) => void }} props
 */
export function AnimationEffectSelect({ categoryId, styleId, value, onChange }) {
  const style = getStyle(categoryId, styleId)
  const options = useMemo(
    () => getCompatibleEffects(categoryId, styleId).map((effect) => ({ value: effect.id, label: effect.name })),
    [categoryId, styleId],
  )
  return (
    <Select
      label="Animation effect"
      value={value}
      options={options}
      onChange={onChange}
      hint={style ? `${options.length} effects work with ${style.name}` : undefined}
    />
  )
}
