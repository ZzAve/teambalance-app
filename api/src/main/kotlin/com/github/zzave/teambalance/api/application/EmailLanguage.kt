package com.github.zzave.teambalance.api.application

import com.github.zzave.teambalance.api.domain.model.Language

fun emailLanguage(stored: Language?, requested: Language?): Language = stored ?: requested ?: Language.NL
