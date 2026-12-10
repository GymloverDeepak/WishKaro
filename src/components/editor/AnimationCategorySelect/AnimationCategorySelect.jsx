import { CATEGORIES } from '@/animations'
import { Select } from '@/components/ui/Select'

const OPTIONS = CATEGORIES.map((category) => ({ value: category.id, label: category.name }))

/** @param {{ value: string, onChange: (categoryId: string) => void }} props */
export function AnimationCategorySelect({ value, onChange }) {
  return <Select label="Animation category" value={value} options={OPTIONS} onChange={onChange} />
}
