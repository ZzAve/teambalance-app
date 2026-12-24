import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, within } from 'storybook/test'
import { HISTORY } from '@shared/testing/history-fixtures'
import { AttendanceHistoryView } from '@entities/event/ui/AttendanceHistoryView'
import { AnswerSheet, type AnswerTarget } from './AnswerSheet'

const TARGET: AnswerTarget = {
  userId: 'u-4',
  displayName: 'Sofia',
  state: 'MAYBE',
  isSelf: false,
  position: 'Middle',
}

const meta = {
  title: 'features/attendance-toggle/AnswerSheet',
  component: AnswerSheet,
  args: { target: TARGET, onRespond: fn(), onClose: fn() },
} satisfies Meta<typeof AnswerSheet>

export default meta

type Story = StoryObj<typeof meta>

export const Open: Story = {
  args: { history: <AttendanceHistoryView changes={HISTORY} viewerId="u-me" /> },
  play: async ({ userEvent, args }) => {
    const sheet = within(await within(document.body).findByRole('dialog'))
    await expect(sheet.getByText('Sofia')).toBeInTheDocument()
    await expect(sheet.getByText('Middle · currently maybe · you are answering for them')).toBeInTheDocument()
    await expect(sheet.getByRole('button', { name: 'Maybe' })).toHaveAttribute('aria-pressed', 'true')

    const show = sheet.getByRole('button', { name: 'Show history' })
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(sheet.queryByRole('list')).not.toBeInTheDocument()
    await userEvent.click(show)
    await expect(show).toHaveAttribute('aria-expanded', 'true')
    await expect(sheet.getAllByRole('listitem')).toHaveLength(3)
    await userEvent.click(sheet.getByRole('button', { name: 'Hide history' }))
    await expect(show).toHaveAttribute('aria-expanded', 'false')
    await expect(sheet.queryByRole('list')).not.toBeInTheDocument()

    await userEvent.click(sheet.getByRole('button', { name: "Can't" }))
    await expect(args.onRespond).toHaveBeenCalledWith('u-4', 'ABSENT')
    await expect(args.onClose).toHaveBeenCalled()
    // The click left focus on the button; its ring would read as a second selection in the picture.
    ;(document.activeElement as HTMLElement | null)?.blur()
  },
}
