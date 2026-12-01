// Rejected: Bunq no longer accepts the stored connection, an Admin reconnects in the team settings; Unavailable: Bunq did not answer. Amounts and the beer price are euro cents; date is an ISO-8601 calendar date; balance, beerPrice and beerCount are set only when state is Connected, and beerPrice and beerCount only when the team configured a price. payments is set in every state but Off: the Bunq payments of a Connected pool together with the out-of-pocket expenses, newest first, and in NotConnected, Unavailable and Rejected the out-of-pocket expenses alone, which need no Bunq. canTopUp is true when the state is Connected and a bunq.me link is set: a top-up goes to the connected account (ADR-0048). id is Bunq's payment id, or the app's own id for an out-of-pocket expense (outOfPocket is true): an expense a member paid with their own money (ADR-0048). It has direction Out, name is what was bought and memberId is the member who paid; it counts as an expense and as a contribution of that member of the same amount, and it is not part of the balance. receiptVersion is set when an expense has a receipt, which is served outside this contract at /api/team/money-pool/payments/{id}/receipt?v={receiptVersion} (ReceiptController). On a payment attributed to a member, name is that member's display name for everyone, and counterpartyName is the name on the bank statement, set only for an Admin and for that member (ADR-0046); memberId is the member a payment is attributed to through their payment aliases or the user id in a top-up description, null when none; a payment's id is also what ClaimPayment takes. The counterparty IBAN and description are never returned. refreshing is true when the figures are older than the refresh interval of the server and Bunq is being asked again: a GET a few seconds later has the new ones.
type PaymentDate = String

enum MoneyPoolState {
    Off, NotConnected, Unavailable, Rejected, Connected
}

enum PaymentDirection {
    In, Out
}

type Payment {
    id: String,
    date: PaymentDate,
    name: String,
    amount: Integer,
    direction: PaymentDirection,
    receiptVersion: String?,
    memberId: String?,
    counterpartyName: String?,
    outOfPocket: Boolean
}

type MoneyPool {
    state: MoneyPoolState,
    balance: Integer?,
    payments: Payment[]?,
    beerPrice: Integer?,
    beerCount: Integer?,
    canTopUp: Boolean,
    refreshing: Boolean
}

endpoint GetMoneyPool GET /api/team/money-pool -> {
    200 -> MoneyPool
}

// Records an out-of-pocket expense: userId paid amount (euro cents, 1 to 1000000) for the team with their own money on date. Needs no Bunq Connection. A member records for themselves; an Admin for any member of the team; anyone else gets 403. description is trimmed, 1..100 characters. 400: a bad amount or description, a date in the future or before the first day the pool covers (the season start once it has begun, else the last 90 days). 404: the user is not a member. 409 MONEY_POOL_NOT_READABLE: the pool is switched off. The answer is the payment as GetMoneyPool then lists it; a receipt is added to its id like to any expense.
type OutOfPocketExpenseRequest {
    userId: String,
    amount: Integer,
    date: PaymentDate,
    description: String
}

endpoint RecordOutOfPocketExpense POST OutOfPocketExpenseRequest /api/team/money-pool/out-of-pocket-expenses -> {
    201 -> Payment
    400 -> Unit
    403 -> Unit
    404 -> Unit
    409 -> Unit
}

// Replaces everything but the receipt of an out-of-pocket expense, under the rules of RecordOutOfPocketExpense. The member who paid and an Admin may; only an Admin may change userId. 404: no such out-of-pocket expense (a Bunq payment's id included), or the new userId is not a member.
endpoint UpdateOutOfPocketExpense PUT OutOfPocketExpenseRequest /api/team/money-pool/out-of-pocket-expenses/{paymentId: String} -> {
    200 -> Payment
    400 -> Unit
    403 -> Unit
    404 -> Unit
    409 -> Unit
}

// Deletes an out-of-pocket expense and its receipt. The member who paid and an Admin may; anyone else gets 403. 404: no such out-of-pocket expense (a Bunq payment's id included).
endpoint DeleteOutOfPocketExpense DELETE /api/team/money-pool/out-of-pocket-expenses/{paymentId: String} -> {
    204 -> Unit
    403 -> Unit
    404 -> Unit
}

// Admin-only. A PUT replaces every setting; a null beerPrice or bunqMeLink clears it. beerPrice is euro cents between 1 and 10000; bunqMeLink is normalised to https://bunq.me/{name}, anything else is a 400.
type MoneyPoolSettings {
    enabled: Boolean,
    beerPrice: Integer?,
    bunqMeLink: String?
}

endpoint GetMoneyPoolSettings GET /api/team/money-pool/settings -> {
    200 -> MoneyPoolSettings
    403 -> Unit
}

endpoint PutMoneyPoolSettings PUT MoneyPoolSettings /api/team/money-pool/settings -> {
    200 -> MoneyPoolSettings
    403 -> Unit
}

// A bunq.me link for paying the pool, amount in whole euros between 1 and 500 (400 outside). 404 whenever canTopUp of GetMoneyPool is false: the pool is Off, the team has no bunq.me link, there is no Bunq Connection with a picked account, or the pool does not read as Connected (Rejected, or Unavailable with no earlier read to serve). 403 when a Platform Admin is acting as the team (ADR-0024): top-up is a member's action. Bunq is asked only when this server has not read the pool before, as for GetMoneyPool.
type TopUpLink {
    url: String
}

endpoint GetTopUpLink GET /api/team/money-pool/top-up-link ? {amount: Integer} -> {
    200 -> TopUpLink
    403 -> Unit
    404 -> Unit
}

// Admin-only. connectAvailable is false while Bunq connecting is switched off for this deployment; starting a connection answers 404 then. connected: the team has a Bunq Connection. accountPicked: it also names the one account the pool reads; a connection without one reads as NotConnected on the pool.
type BunqConnectionStatus {
    connectAvailable: Boolean,
    connected: Boolean,
    accountPicked: Boolean
}

endpoint GetBunqConnection GET /api/team/money-pool/connection -> {
    200 -> BunqConnectionStatus
    403 -> Unit
}

// Admin-only. Returns the Bunq page the browser goes to for approving access; Bunq sends it back to the API's callback, which redirects to the team settings with ?bunq=connected, declined or error. Allowed while already connected: the new grant replaces the old one. 404 when connecting is switched off.
type BunqAuthorization {
    url: String
}

endpoint StartBunqConnection POST /api/team/money-pool/connection -> {
    201 -> BunqAuthorization
    403 -> Unit
    404 -> Unit
}

// Admin-only. Deleting removes the stored Bunq secrets; deleting while not connected is a no-op.
endpoint DisconnectBunq DELETE /api/team/money-pool/connection -> {
    204 -> Unit
    403 -> Unit
}

// Admin-only. The accounts the current grant covers, and the one the pool reads (null until picked). 404: not connected. 422 BUNQ_REJECTED: the stored grant cannot be used (it does not decrypt, or Bunq rejects it), reconnect. 503: Bunq did not answer, try again.
type BunqAccount {
    id: String,
    name: String
}

type BunqAccounts {
    accounts: BunqAccount[],
    selectedAccountId: String?
}

endpoint GetBunqAccounts GET /api/team/money-pool/connection/account -> {
    200 -> BunqAccounts
    403 -> Unit
    404 -> Unit
    422 -> Unit
    503 -> Unit
}

// Admin-only. Picks the account the pool reads. 400: the id is not one of the grant's accounts. 404: not connected. 422 BUNQ_REJECTED: the stored grant cannot be used (it does not decrypt, or Bunq rejects it), reconnect. 503: Bunq did not answer, try again.
type PickBunqAccount {
    accountId: String
}

endpoint PutBunqAccount PUT PickBunqAccount /api/team/money-pool/connection/account -> {
    204 -> Unit
    400 -> Unit
    403 -> Unit
    404 -> Unit
    422 -> Unit
    503 -> Unit
}
