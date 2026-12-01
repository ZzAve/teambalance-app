import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, within } from 'storybook/test'
import { Pencil, Receipt, UserCheck } from 'lucide-react'
import type { Member } from '@shared/api/members'
import type { Payment } from '@shared/api/money-pool'
import { Button } from '@shared/ui/button'
import { Stack } from '@shared/testing/stack'
import { withRouter } from '@shared/testing/router-decorator'
import { darkMode } from '../../../../.storybook/modes'
import { MoneyPoolView } from './MoneyPoolView'

// MoneyPoolView is the prop-only money pool behind the MoneyPool container, so every state renders
// without a network (ADR-0017). It has no callback props: the top-up button is a slot, and the
// payment list's "Show all" is state inside the connected pool, so Interactions asserts the rendered
// result instead of a spy.
//
// Three-story shape (ADR-0032 §1):
//   1. Data — the connected pool: balance, In and Spent totals, graph and payment list, with one out-of-pocket expense.
//   2. Shells — every other state stacked: loading, error, off, not connected (member, and the admin's card to connect
//      Bunq), not connected and unavailable with out-of-pocket expenses (which need no Bunq, ADR-0048),
//      unavailable, rejected (member, admin, admin with connecting off), top-up only on a connected pool with a link (the admin's hint without one), and connected edge cases (no payments, same-day duplicates, missing balance, no beer price, an empty pool).
//   3. Interactions — expand and collapse the payment list past its first 15.
const PAYMENTS: Payment[] = [
  { id: '1005', date: '2026-10-06', name: 'Lisa de Vries', amount: 2000, direction: 'In', memberId: 'u-lisa', counterpartyName: undefined, receiptVersion: undefined, outOfPocket: false },
  { id: 'oop-1', date: '2026-10-05', name: 'Match balls', amount: 1250, direction: 'Out', memberId: 'u-lisa', counterpartyName: undefined, receiptVersion: undefined, outOfPocket: true },
  { id: '1006', date: '2026-10-04', name: 'Sporthal De Kuil', amount: 4500, direction: 'Out', memberId: undefined, counterpartyName: undefined, receiptVersion: 'a1b2', outOfPocket: false },
  { id: '1007', date: '2026-09-29', name: 'Tom Bakker', amount: 1000, direction: 'In', memberId: undefined, counterpartyName: undefined, receiptVersion: undefined, outOfPocket: false },
]

// The roster behind the attributed payment. Named apart from the payment so the Toppers do not repeat a payment's text.
const MEMBERS: Member[] = [
  { userId: 'u-lisa', displayName: 'Lisa V.', role: 'USER', position: undefined, onboarded: true, shirtNumber: undefined, photoVersion: undefined },
]

// 18 payments, newest first, one a day from 20 Oct back to 3 Oct, for the 15-row cut-off.
// What the pool lists without a working Bunq connection: the out-of-pocket expenses alone.
const EXPENSES = PAYMENTS.filter((p) => p.outOfPocket)

const MANY_PAYMENTS: Payment[] = Array.from({ length: 18 }, (_, i) => ({
  id: String(2000 + i),
  memberId: undefined,
  counterpartyName: undefined,
  receiptVersion: undefined,
  outOfPocket: false,
  date: `2026-10-${String(20 - i).padStart(2, '0')}`,
  name: `Payment ${i + 1}`,
  amount: 1000 + i * 100,
  direction: i % 3 === 0 ? 'Out' : 'In',
}))

const meta = {
  title: 'widgets/money-pool/MoneyPoolView',
  component: MoneyPoolView,
  // The admin's link to the Bunq settings is built from the team in the URL.
  decorators: [withRouter],
  parameters: { router: { initialEntries: ['/t/setpoint-vt/money'] } },
  args: {
    state: 'Connected',
    isLoading: false,
    isError: false,
    isAdmin: false,
    balance: 18750,
    payments: PAYMENTS,
    beerPrice: 270,
    beerCount: 69,
    seasonSet: true,
    today: '2026-10-07',
    members: MEMBERS,
    canTopUp: true,
    topUp: <Button size="lg">Top up</Button>,
    recordExpense: <Button size="lg" variant="outline">Add an expense you paid</Button>,
    // Icon buttons named by aria-label, like the real slot controls: text inside a 40px icon button spills over the amounts.
    editExpense: (expense: Payment) => (
      <Button variant="ghost" size="icon" aria-label={`Edit ${expense.name}`} className="shrink-0 text-muted-foreground">
        <Pencil size={18} aria-hidden="true" />
      </Button>
    ),
    receipt: (expense: Payment) => (
      <Button variant="ghost" size="icon" aria-label={`Receipt ${expense.name}`} className="shrink-0 text-muted-foreground">
        <Receipt size={18} aria-hidden="true" />
      </Button>
    ),
    claim: (payment: Payment) => (
      <Button variant="ghost" size="icon" aria-label={`Claim ${payment.name}`} className="shrink-0 text-muted-foreground">
        <UserCheck size={18} aria-hidden="true" />
      </Button>
    ),
  },
} satisfies Meta<typeof MoneyPoolView>

export default meta

type Story = StoryObj<typeof meta>

export const Data: Story = {
  // MoneyPageView's Data owns the connected picture (ADR-0032 §3).
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    const balance = within(canvas.getByRole('region', { name: 'Balance' }))
    await expect(balance.getByText('Pool balance')).toBeInTheDocument()
    await expect(balance.getByText('This season')).toBeInTheDocument()
    await expect(balance.getByText(/^€187\.50$/)).toBeInTheDocument()
    // In and Spent are totals over the payments listed: 20 + 10 in and 45 out through the bank, and the
    // 12.50 Lisa paid with her own money, which is in both.
    await expect(balance.getByText('In').nextElementSibling).toHaveTextContent(/42\.50/)
    await expect(balance.getByText('Spent').nextElementSibling).toHaveTextContent(/57\.50/)
    // Contributed is the part of In that has a member: Lisa's 20 and her 12.50; Tom's 10 has none.
    await expect(balance.getByText('Contributed').nextElementSibling).toHaveTextContent(/32\.50/)
    // The Toppers follow Payments and say how much came in without a name.
    const toppers = within(canvas.getByRole('region', { name: 'Toppers' }))
    await expect(toppers.getByText('Number 1: Lisa V., €32.50')).toBeInTheDocument()
    await expect(toppers.getByText('€10.00 came in without a name we know.')).toBeInTheDocument()
    // The graph is a static image whose name carries the summary.
    await expect(balance.getByRole('img', { name: /The pot went from .*to .*187\.50 on 6 Oct/ })).toBeInTheDocument()
    await expect(balance.queryByRole('slider')).not.toBeInTheDocument()
    // The beer counter lives inside the balance card.
    const beers = within(balance.getByRole('group', { name: 'Beer Counter' }))
    await expect(beers.getByText(/The pool balance covers 69 beers at .*2\.70 each\./)).toBeInTheDocument()
    // The button follows the Balance card.
    const topUp = canvas.getByRole('button', { name: 'Top up' })
    const balanceCard = canvas.getByRole('region', { name: 'Balance' })
    await expect(balanceCard.compareDocumentPosition(topUp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The out-of-pocket button follows Top up.
    const recordExpense = canvas.getByRole('button', { name: 'Add an expense you paid' })
    await expect(topUp.compareDocumentPosition(recordExpense) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const payments = within(canvas.getByRole('region', { name: 'Payments' }))
    // One flat list, newest first, with no week labels.
    await expect(payments.queryAllByRole('heading', { level: 4 })).toHaveLength(0)
    const [lisa, balls, sporthal, tom] = payments.getAllByRole('listitem')
    await expect(lisa).toHaveTextContent('Lisa de Vries')
    // A top-up with a member shows that member's face and roster name; other money shows its direction.
    await expect(lisa).toHaveTextContent('LV')
    // The face is decorative: the row's accessible text starts at the payment's name.
    await expect(within(lisa).getByText('LV').closest('[aria-hidden="true"]')).not.toBeNull()
    await expect(within(lisa).getByText('Lisa V. · Tue 6 Oct')).toBeInTheDocument()
    await expect(within(tom).getByText(/^Tue 29 Sept?$/)).toBeInTheDocument()
    await expect(payments.getAllByText(/Incoming/)).toHaveLength(2)
    await expect(payments.getByText(/Outgoing/)).toBeInTheDocument()
    // The sign is visual only; screen readers get the direction from the sr-only text.
    await expect(within(lisa).getByText('+')).toHaveAttribute('aria-hidden', 'true')
    await expect(within(lisa).getByText(/20\.00/)).toHaveClass('text-green-ink')
    await expect(within(sporthal).getByText('−')).toHaveAttribute('aria-hidden', 'true')
    await expect(within(sporthal).getByText(/45\.00/)).toHaveClass('text-orange-ink')
    // An out-of-pocket expense names who paid, has no sign or colour, and takes a receipt and the edit control.
    await expect(within(balls).getByText('Paid by Lisa V. · Mon 5 Oct')).toBeInTheDocument()
    await expect(within(balls).getByText('Paid by a member, not from the pool')).toHaveClass('sr-only')
    await expect(within(balls).queryByText('−')).not.toBeInTheDocument()
    await expect(within(balls).getByText(/12\.50/)).not.toHaveClass('text-orange-ink')
    await expect(within(balls).getByRole('button', { name: 'Receipt Match balls' })).toBeInTheDocument()
    await expect(payments.getAllByRole('button', { name: /^Edit / })).toEqual([within(balls).getByRole('button', { name: 'Edit Match balls' })])
    // The receipt control sits on expenses only.
    await expect(payments.getByRole('button', { name: 'Receipt Sporthal De Kuil' })).toBeInTheDocument()
    await expect(payments.queryByRole('button', { name: 'Receipt Lisa de Vries' })).not.toBeInTheDocument()
    // The claim slot fills the incoming rows, as the receipt slot fills the expenses.
    await expect(payments.getByRole('button', { name: 'Claim Lisa de Vries' })).toBeInTheDocument()
    await expect(payments.queryByRole('button', { name: 'Claim Sporthal De Kuil' })).not.toBeInTheDocument()
  },
}

export const Shells: Story = {
  // Carries the dark-mode baseline for every pool state; under reduced motion, so the Toppers and the beer count are at their final state.
  parameters: { chromatic: { modes: darkMode, prefersReducedMotion: 'reduce' } },
  render: (args) => {
    // Without a working connection the API sends the out-of-pocket expenses alone.
    const noBank = { ...args, payments: [] }
    return (
    <Stack
      items={{
        Loading: <MoneyPoolView {...noBank} state={undefined} isLoading />,
        Error: <MoneyPoolView {...noBank} state={undefined} isError />,
        Off: <MoneyPoolView {...noBank} state="Off" />,
        'Not connected (member)': <MoneyPoolView {...noBank} state="NotConnected" />,
        'Not connected (admin)': <MoneyPoolView {...noBank} state="NotConnected" isAdmin />,
        'Not connected (admin, connecting off)': <MoneyPoolView {...noBank} state="NotConnected" isAdmin connectAvailable={false} />,
        'Not connected (admin, can connect)': <MoneyPoolView {...noBank} state="NotConnected" isAdmin connectAvailable />,
        'Not connected (admin, account pending)': (
          <MoneyPoolView {...noBank} state="NotConnected" isAdmin connectAvailable accountPending />
        ),
        'Not connected (admin, account pending, connecting off)': (
          <MoneyPoolView {...noBank} state="NotConnected" isAdmin connectAvailable={false} accountPending />
        ),
        Unavailable: <MoneyPoolView {...noBank} state="Unavailable" />,
        'Rejected (member)': <MoneyPoolView {...noBank} state="Rejected" />,
        'Rejected (admin)': <MoneyPoolView {...noBank} state="Rejected" isAdmin connectAvailable />,
        'Rejected (admin, connecting off)': <MoneyPoolView {...noBank} state="Rejected" isAdmin connectAvailable={false} />,
        'Not connected, with expenses': <MoneyPoolView {...noBank} state="NotConnected" payments={EXPENSES} />,
        'Unavailable, with expenses': <MoneyPoolView {...noBank} state="Unavailable" payments={EXPENSES} />,
        'No link (member)': <MoneyPoolView {...args} canTopUp={false} />,
        'No link (admin)': <MoneyPoolView {...args} canTopUp={false} isAdmin />,
        'No link (admin, not connected)': <MoneyPoolView {...noBank} state="NotConnected" canTopUp={false} isAdmin connectAvailable />,
        'No link (admin, unavailable)': <MoneyPoolView {...noBank} state="Unavailable" canTopUp={false} isAdmin />,
        'No link (admin, rejected)': <MoneyPoolView {...noBank} state="Rejected" canTopUp={false} isAdmin connectAvailable />,
        'No season': <MoneyPoolView {...args} seasonSet={false} />,
        'No payments': <MoneyPoolView {...args} payments={[]} />,
        'Same-day duplicates': <MoneyPoolView {...args} payments={[PAYMENTS[0], { ...PAYMENTS[0], id: '1008' }]} />,
        'Roster name same as payment': <MoneyPoolView {...args} payments={[{ ...PAYMENTS[0], name: 'Lisa V.' }]} />,
        'Missing balance': <MoneyPoolView {...args} balance={undefined} />,
        'Roster loading': <MoneyPoolView {...args} members={undefined} />,
        'No beer price': <MoneyPoolView {...args} beerPrice={undefined} beerCount={undefined} />,
        'Empty pool': <MoneyPoolView {...args} balance={0} beerCount={0} />,
      }}
    />
    )
  },
  play: async ({ canvas }) => {
    const region = (name: string) => within(canvas.getByRole('region', { name }))
    await expect(region('Loading').getByRole('status')).toHaveTextContent('Loading…')
    await expect(region('Error').getByRole('alert')).toHaveTextContent(/couldn't load/i)
    await expect(region('Off').getByText('The money pool is switched off for this team')).toBeInTheDocument()
    // A member of a team without Bunq is not asked to connect it: the pool is their expenses alone.
    await expect(region('Not connected (member)').queryByRole('region', { name: 'No bank account connected' })).not.toBeInTheDocument()
    await expect(region('Not connected (member)').queryByText(/bunq/i)).not.toBeInTheDocument()
    // The admin gets one card on what connecting adds. Until the status is known (or when it could not be read) it promises nothing.
    const card = (name: string) => within(region(name).getByRole('region', { name: 'No bank account connected' }))
    const settingsLink = { name: 'Go to Bunq settings' }
    await expect(card('Not connected (admin)').getByText(/with the team.s bunq account connected, the balance shows here and members can top up/i)).toBeInTheDocument()
    await expect(card('Not connected (admin)').queryByRole('link', settingsLink)).not.toBeInTheDocument()
    await expect(card('Not connected (admin, connecting off)').getByText(/connecting the team.s bunq account is coming soon/i)).toBeInTheDocument()
    await expect(card('Not connected (admin, connecting off)').queryByRole('link', settingsLink)).not.toBeInTheDocument()
    await expect(card('Not connected (admin, can connect)').getByText(/connect the team.s bunq account to show the balance/i)).toBeInTheDocument()
    await expect(card('Not connected (admin, can connect)').getByRole('link', settingsLink)).toHaveAttribute('href', '/t/setpoint-vt/team/settings/bunq')
    await expect(card('Not connected (admin, account pending)').getByText(/pick the account the pool reads/i)).toBeInTheDocument()
    await expect(card('Not connected (admin, account pending)').getByRole('link', settingsLink)).toHaveAttribute('href', '/t/setpoint-vt/team/settings/bunq')
    // With connecting off the settings show nothing to pick from, so the coming-soon copy stands.
    const pendingOff = card('Not connected (admin, account pending, connecting off)')
    await expect(pendingOff.queryByText(/pick the account/i)).not.toBeInTheDocument()
    await expect(pendingOff.getByText(/connecting the team.s bunq account is coming soon/i)).toBeInTheDocument()
    await expect(region('Unavailable').getByText('The pool is unavailable right now')).toBeInTheDocument()
    const rejectedMember = region('Rejected (member)')
    await expect(rejectedMember.getByText('The pool is unavailable right now')).toBeInTheDocument()
    await expect(rejectedMember.getByText(/Bunq no longer accepts the team's connection\. An admin needs to reconnect it\./)).toBeInTheDocument()
    await expect(rejectedMember.queryByText(/team settings/)).not.toBeInTheDocument()
    const rejectedAdmin = region('Rejected (admin)')
    await expect(rejectedAdmin.getByText(/Bunq no longer accepts the team's connection\. Reconnect it in the team settings\./)).toBeInTheDocument()
    await expect(rejectedAdmin.queryByText(/An admin needs to/)).not.toBeInTheDocument()
    // With connecting off the settings show nothing to reconnect with, so the copy does not point there.
    const rejectedOff = region('Rejected (admin, connecting off)')
    await expect(rejectedOff.getByText(/Bunq no longer accepts the team's connection\. Reconnect it\./)).toBeInTheDocument()
    await expect(rejectedOff.queryByText(/team settings/)).not.toBeInTheDocument()
    // A top-up goes to the connected account, so Top up shows only on a Connected pool, whatever canTopUp says.
    for (const name of ['Off', 'Not connected (member)', 'Not connected (admin, can connect)', 'Unavailable', 'Rejected (member)', 'Rejected (admin)']) {
      await expect(region(name).queryByRole('button', { name: 'Top up' })).not.toBeInTheDocument()
    }
    await expect(region('No link (member)').queryByRole('button', { name: 'Top up' })).not.toBeInTheDocument()
    await expect(region('No link (member)').queryByText(/bunq\.me link/)).not.toBeInTheDocument()
    await expect(region('No link (admin)').queryByRole('button', { name: 'Top up' })).not.toBeInTheDocument()
    await expect(region('No link (admin)').getByText(/Add the team.s bunq\.me link in the team settings/)).toBeInTheDocument()
    // The hint belongs to a pool that shows a balance; without one it only adds a second to-do under the notice.
    for (const name of ['No link (admin, not connected)', 'No link (admin, unavailable)', 'No link (admin, rejected)']) {
      await expect(region(name).queryByText(/bunq\.me link/)).not.toBeInTheDocument()
      await expect(region(name).queryByRole('button', { name: 'Top up' })).not.toBeInTheDocument()
    }
    // Out-of-pocket expenses need no Bunq: the button shows in every state but Off, with a line that says what it is for.
    for (const name of ['Not connected (member)', 'Unavailable', 'Rejected (member)', 'No link (admin, not connected)']) {
      await expect(region(name).getByRole('button', { name: 'Add an expense you paid' })).toBeInTheDocument()
      await expect(region(name).getByText(/^Paid something for the team with your own money\?/)).toBeInTheDocument()
      await expect(region(name).queryByRole('region', { name: 'Payments' })).not.toBeInTheDocument()
    }
    await expect(region('Off').queryByRole('button', { name: 'Add an expense you paid' })).not.toBeInTheDocument()
    // With expenses the expenses, their total and the Toppers show.
    const withExpenses = region('Not connected, with expenses')
    await expect(withExpenses.queryByText(/^Paid something for the team/)).not.toBeInTheDocument()
    await expect(within(withExpenses.getByRole('region', { name: 'Paid by members' })).getByText(/12\.50/)).toBeInTheDocument()
    await expect(within(withExpenses.getByRole('region', { name: 'Payments' })).getByText('Paid by Lisa V. · Mon 5 Oct')).toBeInTheDocument()
    await expect(within(withExpenses.getByRole('region', { name: 'Toppers' })).getByText('Number 1: Lisa V., €12.50')).toBeInTheDocument()
    await expect(withExpenses.queryByRole('region', { name: 'Balance' })).not.toBeInTheDocument()
    // Nothing is missing when the team has no Bunq; with a broken connection the list and the ranking say they are incomplete.
    await expect(withExpenses.queryByText('Bunq payments are missing')).not.toBeInTheDocument()
    const broken = region('Unavailable, with expenses')
    await expect(broken.getByText('The pool is unavailable right now')).toBeInTheDocument()
    const missing = within(broken.getByRole('region', { name: 'Bunq payments are missing' }))
    await expect(missing.getByText(/This list and the ranking show only what members paid themselves\./)).toBeInTheDocument()
    await expect(broken.getByRole('region', { name: 'Bunq payments are missing' }).compareDocumentPosition(broken.getByRole('region', { name: 'Payments' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await expect(region('No payments').getByText('No payments in this period.')).toBeInTheDocument()
    await expect(within(region('No season').getByRole('region', { name: 'Balance' })).getByText('Last 90 days')).toBeInTheDocument()
    await expect(region('No payments').queryByRole('img')).not.toBeInTheDocument()
    await expect(region('Same-day duplicates').getAllByText('Lisa de Vries')).toHaveLength(2)
    // A roster name that only repeats the payment's name is left out of the line under it.
    await expect(within(within(region('Roster name same as payment').getByRole('region', { name: 'Payments' })).getByRole('list')).getByText(/^Tue 6 Oct$/)).toBeInTheDocument()
    await expect(region('Missing balance').getByText(/couldn't load/i)).toBeInTheDocument()
    // Without the roster the Toppers would name everyone a former member, so they wait for it.
    await expect(region('Roster loading').queryByRole('region', { name: 'Toppers' })).not.toBeInTheDocument()
    await expect(region('No beer price').queryByRole('group', { name: 'Beer Counter' })).not.toBeInTheDocument()
    await expect(within(region('Empty pool').getByRole('group', { name: 'Beer Counter' })).getByText(/covers 0 beers/)).toBeInTheDocument()
  },
}

export const Interactions: Story = {
  args: { payments: MANY_PAYMENTS, balance: 50000 },
  parameters: { chromatic: { disableSnapshot: true } },
  play: async ({ canvas }) => {
    const payments = within(canvas.getByRole('region', { name: 'Payments' }))

    // The list stops at 15; the same button expands it and collapses it again, and keeps focus.
    await expect(payments.getAllByRole('listitem')).toHaveLength(15)
    const toggle = payments.getByRole('button', { name: 'Show all 18 payments' })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    await expect(payments.getAllByRole('listitem')).toHaveLength(18)
    await expect(toggle).toHaveTextContent('Show fewer')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(toggle).toHaveFocus()
    await userEvent.click(toggle)
    await expect(payments.getAllByRole('listitem')).toHaveLength(15)
    await expect(toggle).toHaveFocus()
  },
}
