import { useMemo } from 'react'
import { getCategory } from '@/animations'
import { Select } from '@/components/ui/Select'

/**
 * Visual styles of the selected category.
 * @param {{ categoryId: string, value: string, onChange: (styleId: string) => void }} props
 */
export function VisualStyleSelect({ categoryId, value, onChange }) {
  const category = getCategory(categoryId)
  const options = useMemo(
    () => (category?.styles ?? []).map((style) => ({ value: style.id, label: style.name })),
    [category],
  )
  return (
    <Select
      label="Visual style"
      value={value}
      options={options}
      onChange={onChange}
      hint={category ? `${options.length} ${category.name.toLowerCase()} styles` : undefined}
    />
  )
}
