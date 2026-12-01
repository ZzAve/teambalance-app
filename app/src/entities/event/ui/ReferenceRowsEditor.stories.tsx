import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn } from 'storybook/test'
import type { ReferenceRow } from '../lib/references'
import { ReferenceRowsEditor } from './ReferenceRowsEditor'

function Harness({
  initial = [] as ReferenceRow[],
  onChange,
}: {
  initial?: ReferenceRow[]
  onChange?: (rows: ReferenceRow[]) => void
}) {
  const [rows, setRows] = useState<ReferenceRow[]>(initial)
  return (
    <ReferenceRowsEditor
      rows={rows}
      onChange={(next) => {
        onChange?.(next)
        setRows(next)
      }}
    />
  )
}

const meta = {
  title: 'entities/event/ReferenceRowsEditor',
  component: Harness,
  args: { onChange: fn() },
} satisfies Meta<typeof Harness>

export default meta

type Story = StoryObj<typeof meta>

export const AddAndRemove: Story = {
  play: async ({ canvas, userEvent }) => {
    await expect(canvas.queryByLabelText('Link 1 URL')).not.toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: /Add link/ }))
    await expect(canvas.getByLabelText('Link 1 URL')).toBeInTheDocument()
    await expect(canvas.getByLabelText('Link 1 label')).toBeInTheDocument()

    await userEvent.click(canvas.getByRole('button', { name: /Add link/ }))
    await expect(canvas.getByLabelText('Link 2 URL')).toBeInTheDocument()

    await userEvent.click(canvas.getByRole('button', { name: 'Remove link 1' }))
    await expect(canvas.queryByLabelText('Link 2 URL')).not.toBeInTheDocument()
    await expect(canvas.getByLabelText('Link 1 URL')).toBeInTheDocument()
  },
}

export const Prefilled: Story = {
  args: { initial: [{ title: 'Nevobo', url: 'https://nevobo.nl' }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Link 1 label')).toHaveValue('Nevobo')
    await expect(canvas.getByLabelText('Link 1 URL')).toHaveValue('https://nevobo.nl')
  },
}

export const ReportsEdits: Story = {
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: /Add link/ }))
    await expect(args.onChange).toHaveBeenCalledWith([{ title: '', url: '' }])

    await userEvent.type(canvas.getByLabelText('Link 1 URL'), 'https://nevobo.nl')
    await expect(args.onChange).toHaveBeenLastCalledWith([{ title: '', url: 'https://nevobo.nl' }])
  },
}
