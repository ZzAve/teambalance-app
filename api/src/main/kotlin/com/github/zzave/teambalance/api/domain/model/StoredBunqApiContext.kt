package com.github.zzave.teambalance.api.domain.model

data class StoredBunqApiContext(val grant: EncryptedToken, val context: EncryptedToken?)
