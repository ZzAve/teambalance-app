// The hero chat. Every message has a kind: 'attend' (who is coming) and 'pay' (who still has to pay)
// are what TeamBalance takes over; 'keep' (compliments, photos) stays in the chat.
export const initialState = () => ({ attend: false, pay: false, last: null })

export const act = (state, kind) => (state[kind] ? state : { ...state, [kind]: true, last: kind })

export const showOldWay = () => ({ ...initialState(), last: 'back' })

const visible = (state, k) => k === 'keep' || !state[k]
export const shown = (state, kinds) => kinds.filter((k) => visible(state, k)).length
export const noise = (state, kinds) => kinds.filter((k) => k !== 'keep' && visible(state, k)).length

// copy: { idle, attend, pay, done, oldBack }
export const statusText = (state, copy) => {
  if (state.attend && state.pay) return copy.done
  if (state.last === 'back') return copy.oldBack
  return copy[state.last ?? 'idle']
}
