package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.exception.ExpenseNotFoundException
import com.github.zzave.teambalance.api.domain.exception.MoneyPoolNotReadableException
import com.github.zzave.teambalance.api.domain.model.ExpenseDescription
import com.github.zzave.teambalance.api.domain.model.MemberId
import com.github.zzave.teambalance.api.domain.model.Money
import com.github.zzave.teambalance.api.domain.model.OutOfPocketExpense
import com.github.zzave.teambalance.api.domain.model.OutOfPocketExpenseId
import com.github.zzave.teambalance.api.domain.model.PaymentId
import com.github.zzave.teambalance.api.domain.model.TeamId
import com.github.zzave.teambalance.api.domain.model.UserId
import com.github.zzave.teambalance.api.domain.port.OutOfPocketExpenseRepository
import com.github.zzave.teambalance.api.domain.port.ReceiptRepository
import java.time.Clock
import java.time.LocalDate

class OutOfPocketExpenseService(
    private val expenseRepository: OutOfPocketExpenseRepository,
    private val receiptRepository: ReceiptRepository,
    private val moneyPoolService: MoneyPoolService,
    private val authorizationService: AuthorizationService,
    private val clock: Clock,
) {
    data class Details(val paidBy: MemberId, val amount: Money, val date: LocalDate, val description: ExpenseDescription)

    fun record(callerId: UserId, teamId: TeamId, details: Details): OutOfPocketExpense {
        requireMayManage(callerId, teamId, details.paidBy)
        // The Virtual Member of an Act-as grant has no team_members row, so an expense cannot be theirs.
        authorizationService.requireRealMember(details.paidBy, teamId)
        return expenseOf(OutOfPocketExpenseId.random(), callerId, teamId, details).also(expenseRepository::insert)
    }

    /**
     * The caller must be allowed to manage the expense as it is stored, and as it becomes: a member cannot
     * hand their expense to someone else. A payer who left the team stays when [Details.paidBy] is unchanged.
     */
    fun update(callerId: UserId, teamId: TeamId, paymentId: PaymentId, details: Details): OutOfPocketExpense {
        val stored = manageable(callerId, teamId, paymentId)
        if (details.paidBy != stored.paidBy) {
            requireMayManage(callerId, teamId, details.paidBy)
            authorizationService.requireRealMember(details.paidBy, teamId)
        }
        val expense = expenseOf(stored.id, callerId, teamId, details)
        // A delete between the read above and this write leaves no row to change.
        if (!expenseRepository.update(expense)) throw ExpenseNotFoundException(paymentId)
        return expense
    }

    fun delete(callerId: UserId, teamId: TeamId, paymentId: PaymentId) {
        val expense = manageable(callerId, teamId, paymentId)
        expenseRepository.delete(expense.id)
        receiptRepository.delete(paymentId)
    }

    private fun manageable(callerId: UserId, teamId: TeamId, paymentId: PaymentId): OutOfPocketExpense {
        authorizationService.requireMember(callerId, teamId)
        val expense = OutOfPocketExpenseId.of(paymentId)?.let(expenseRepository::find) ?: throw ExpenseNotFoundException(paymentId)
        requireMayManage(callerId, teamId, expense.paidBy)
        return expense
    }

    private fun expenseOf(id: OutOfPocketExpenseId, callerId: UserId, teamId: TeamId, details: Details): OutOfPocketExpense {
        val historyStart = moneyPoolService.getMoneyPool(teamId, callerId).historyStart ?: throw MoneyPoolNotReadableException()
        require(!details.date.isAfter(LocalDate.now(clock))) { "The date cannot be in the future" }
        require(!details.date.isBefore(historyStart)) { "The date cannot be before $historyStart" }
        return OutOfPocketExpense(id, details.paidBy, details.amount, details.date, details.description)
    }

    private fun requireMayManage(callerId: UserId, teamId: TeamId, paidBy: MemberId) {
        // Self is the caller's Member id in this Team, never the Account id: the two are different values.
        authorizationService.requireMember(callerId, teamId)
        if (authorizationService.memberIdOf(callerId, teamId) != paidBy) authorizationService.requireAdmin(callerId, teamId)
    }
}
