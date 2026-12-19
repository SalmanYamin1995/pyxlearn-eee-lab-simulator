import type { Reading } from '../../engine/simulator'
import type { Component } from '../../engine/types'

export interface EquipmentProps {
  c: Component
  reading?: Reading
}
