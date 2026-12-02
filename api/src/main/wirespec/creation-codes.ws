type CreationCode {
    code: String,
    createdAt: String,
    expiresAt: String?,
    consumedAt: String?,
    consumedByUserId: String?,
    createdTeamId: String?,
    requestedTeamName: String?,
    requestedBy: String?
}

type CreationCodeList {
    codes: CreationCode[]
}

type CreateCreationCodeRequest {
    expiresAt: String?
}

endpoint ListCreationCodes GET /api/admin/creation-codes -> {
    200 -> CreationCodeList
    403 -> Unit
}

endpoint CreateCreationCode POST CreateCreationCodeRequest /api/admin/creation-codes -> {
    201 -> CreationCode
    403 -> Unit
}

// Revokes an unconsumed code: a hand-made code is deleted, a code minted for a team request is expired now (its row stays linked to the request). 404 for an unknown code; 409 CREATION_CODE_CONSUMED for a consumed one.
endpoint RevokeCreationCode DELETE /api/admin/creation-codes/{code: String} -> {
    204 -> Unit
    403 -> Unit
    404 -> Unit
    409 -> Unit
}
