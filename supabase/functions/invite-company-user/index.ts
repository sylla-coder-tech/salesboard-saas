import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

// Rôles qu'un owner / admin d'entreprise peut attribuer à un nouveau membre.
const TEAM_ROLES = ['admin', 'vendeur', 'comptable', 'lecteur']
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders,
  })
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders })
    }

    // 0) Authentifier l'appelant : la fonction est déployée avec verify_jwt = false,
    //    c'est donc ici que l'on vérifie la session.
    const authHeader = req.headers.get('Authorization') || ''
    const accessToken = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!accessToken) {
      return jsonResponse(
        { step: 'auth', error: 'UNAUTHORIZED', message: 'Authentification requise.' },
        401
      )
    }

    const { entreprise_id, email, role, redirectTo, mode } = await req.json()
    // mode 'lien' : on ne passe pas par l'email, on renvoie un lien à partager (WhatsApp…)
    const parLien = mode === 'lien'

    if (!entreprise_id || !email || !role) {
      return jsonResponse(
        {
          step: 'validation',
          error: 'PARAMS_MISSING',
          message: 'Entreprise, email et rôle sont obligatoires.',
        },
        400
      )
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(accessToken)
    const caller = authData?.user
    if (authError || !caller) {
      return jsonResponse(
        { step: 'auth', error: 'UNAUTHORIZED', message: 'Session invalide ou expirée.' },
        401
      )
    }

    const { data: callerProfile, error: callerProfileError } = await supabaseAdmin
      .from('profils')
      .select('id, entreprise_id, role, role_plateforme')
      .eq('id', caller.id)
      .maybeSingle()

    if (callerProfileError || !callerProfile) {
      return jsonResponse(
        { step: 'auth', error: 'FORBIDDEN', message: 'Profil introuvable.' },
        403
      )
    }

    const cleanEmail = String(email).trim().toLowerCase()
    const cleanRole = String(role).trim().toLowerCase()
    const isSuperAdmin = callerProfile.role_plateforme === 'super_admin'

    if (!EMAIL_REGEX.test(cleanEmail)) {
      return jsonResponse(
        { step: 'validation', error: 'INVALID_EMAIL', message: 'Adresse email invalide.' },
        400
      )
    }

    // 1) Autorisations :
    //    - super admin : peut inviter dans n'importe quelle entreprise, y compris un propriétaire ;
    //    - owner / admin : uniquement dans SA propre entreprise, et jamais un rôle "owner".
    if (isSuperAdmin) {
      if (![...TEAM_ROLES, 'owner'].includes(cleanRole)) {
        return jsonResponse(
          { step: 'validation', error: 'INVALID_ROLE', message: 'Rôle invalide.' },
          400
        )
      }
    } else {
      const callerRole = String(callerProfile.role || '').toLowerCase()
      const sameCompany = callerProfile.entreprise_id === entreprise_id
      if (!sameCompany || !['owner', 'admin'].includes(callerRole)) {
        return jsonResponse(
          {
            step: 'auth',
            error: 'FORBIDDEN',
            message: "Vous n'avez pas le droit d'inviter des membres dans cette entreprise.",
          },
          403
        )
      }
      if (!TEAM_ROLES.includes(cleanRole)) {
        return jsonResponse(
          { step: 'validation', error: 'INVALID_ROLE', message: 'Rôle invalide.' },
          400
        )
      }
    }

    const token = crypto.randomUUID()

    // 2) Vérifier si email déjà utilisé dans auth (en parcourant toutes les pages :
    //    listUsers() seul ne renvoie que les 50 premiers comptes)
    // deno-lint-ignore no-explicit-any
    let existingUser: any = null
    for (let page = 1; page <= 100 && !existingUser; page++) {
      const { data: usersPage, error: listUsersError } =
        await supabaseAdmin.auth.admin.listUsers({ page, perPage: 1000 })

      if (listUsersError) {
        console.error('[invite-company-user] listUsers', listUsersError)
        return jsonResponse(
          {
            step: 'list_users',
            error: 'LIST_USERS_FAILED',
            message: "Impossible de vérifier si l'email existe déjà.",
          },
          500
        )
      }

      const users = usersPage?.users || []
      existingUser =
        users.find((user) => String(user.email || '').toLowerCase() === cleanEmail) || null
      if (users.length < 1000) break
    }

    // Un compte qui a seulement été invité (jamais activé) n'est PAS un compte utilisé :
    // on peut lui renvoyer une invitation. Seul un compte rattaché à une entreprise bloque.
    let alreadyUsed = false
    if (existingUser) {
      const { data: existingProfile } = await supabaseAdmin
        .from('profils')
        .select('id, entreprise_id')
        .eq('id', existingUser.id)
        .maybeSingle()
      alreadyUsed = Boolean(existingProfile?.entreprise_id)
    }

    if (alreadyUsed) {
      return jsonResponse(
        {
          step: 'email_already_used',
          error: 'EMAIL_ALREADY_USED',
          message: 'Cet email est déjà utilisé par un compte existant.',
        },
        400
      )
    }

    // 3) Vérifier si une invitation active existe déjà
    const { data: existingInvitation, error: existingInvitationError } =
      await supabaseAdmin
        .from('invitations_entreprise')
        .select('*')
        .eq('entreprise_id', entreprise_id)
        .eq('email', cleanEmail)
        .eq('statut', 'en_attente')
        .maybeSingle()

    if (existingInvitationError) {
      return jsonResponse(
        {
          step: 'check_existing_invitation',
          error: 'CHECK_INVITATION_FAILED',
          message: "Impossible de vérifier les invitations existantes.",
        },
        500
      )
    }

    // 4) Enregistrer l’invitation, ou réutiliser celle en attente (renvoi)
    const expireAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString()
    const { data: invitationData, error: invitationError } = existingInvitation
      ? await supabaseAdmin
          .from('invitations_entreprise')
          .update({ role: cleanRole, expire_at: expireAt, email_erreur: null })
          .eq('id', existingInvitation.id)
          .select()
          .single()
      : await supabaseAdmin
          .from('invitations_entreprise')
          .insert({
            entreprise_id,
            email: cleanEmail,
            role: cleanRole,
            token,
            statut: 'en_attente',
            expire_at: expireAt,
            email_envoye: false,
            email_erreur: null,
          })
          .select()
          .single()

    if (invitationError) {
      console.error('[invite-company-user] insert invitation', invitationError)
      return jsonResponse(
        {
          step: 'insert_invitation',
          error: 'INSERT_INVITATION_FAILED',
          message: "Impossible d'enregistrer l'invitation.",
        },
        400
      )
    }

    // 5) Construire un redirectTo FIABLE avec le token métier
    const invitationToken = invitationData.token
    const baseRedirect =
      redirectTo && /^https?:\/\//.test(redirectTo)
        ? redirectTo
        : 'http://localhost:5173/accept-invitation'

    const safeRedirectTo = baseRedirect.includes('?')
      ? `${baseRedirect}&token=${encodeURIComponent(invitationToken)}`
      : `${baseRedirect}?token=${encodeURIComponent(invitationToken)}`

    // Un compte déjà confirmé (mais jamais rattaché) ne peut plus recevoir d'« invite » :
    // on passe alors par un lien de connexion (magic link).
    const typeLien = existingUser?.email_confirmed_at ? 'magiclink' : 'invite'
    const metadata = { entreprise_id, invited_role: cleanRole, invitation_token: invitationToken }

    // 5 bis) Mode lien : générer le lien sans envoyer d'email
    if (parLien) {
      const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
        type: typeLien,
        email: cleanEmail,
        options: { redirectTo: safeRedirectTo, data: metadata },
      // deno-lint-ignore no-explicit-any
      } as any)

      const hashed = linkData?.properties?.hashed_token
      if (linkError || !hashed) {
        console.error('[invite-company-user] generateLink', linkError)
        return jsonResponse(
          {
            step: 'generate_link',
            error: linkError?.message || 'LINK_FAILED',
            message: "Impossible de générer le lien d'invitation.",
          },
          400
        )
      }

      // Le lien pointe vers l'application (et non directement vers Supabase) : la personne
      // doit cliquer sur « Continuer », donc l'aperçu automatique de WhatsApp ne le consomme pas.
      const lien = `${safeRedirectTo}&token_hash=${encodeURIComponent(hashed)}&type=${typeLien}`
      return jsonResponse({
        success: true,
        message: "Lien d'invitation généré. Partagez-le avec la personne invitée.",
        invitation_saved: true,
        email_sent: false,
        lien,
      })
    }

    // 6) Tenter d’envoyer l’email
    const { error: inviteError } =
      typeLien === 'invite'
        ? await supabaseAdmin.auth.admin.inviteUserByEmail(cleanEmail, {
            redirectTo: safeRedirectTo,
            data: metadata,
          })
        : await supabaseAdmin.auth.signInWithOtp({
            email: cleanEmail,
            options: { shouldCreateUser: false, emailRedirectTo: safeRedirectTo },
          })

    if (inviteError) {
      const lowerMessage = String(inviteError.message || '').toLowerCase()

      let friendlyMessage =
        "L'invitation a été enregistrée, mais l'email n'a pas pu être envoyé."

      if (lowerMessage.includes('not authorized')) {
        friendlyMessage =
          "Invitation enregistrée, mais le service d'email par défaut de Supabase refuse cette adresse (il n'envoie qu'aux membres de votre équipe Supabase). Configurez un SMTP personnalisé, ou utilisez « Copier le lien » dans la page Invitations."
      } else if (lowerMessage.includes('rate limit')) {
        friendlyMessage =
          "Invitation enregistrée, mais l'email n'a pas pu être envoyé immédiatement à cause de la limite d'envoi. Réessayez plus tard ou utilisez le SMTP personnalisé."
      } else if (
        lowerMessage.includes('email address') ||
        lowerMessage.includes('invalid')
      ) {
        friendlyMessage = 'Adresse email invalide ou refusée par le système.'
      } else if (lowerMessage.includes('email rate limit exceeded')) {
        friendlyMessage =
          "Limite d'envoi d'emails atteinte sur le provider actuel."
      }

      await supabaseAdmin
        .from('invitations_entreprise')
        .update({
          email_envoye: false,
          email_erreur: inviteError.message,
        })
        .eq('id', invitationData.id)

      return jsonResponse(
        {
          step: 'invite_user_by_email',
          error: inviteError.message,
          message: friendlyMessage,
          invitation_saved: true,
          email_sent: false,
        },
        200
      )
    }

    // 7) Marquer l’email comme envoyé
    await supabaseAdmin
      .from('invitations_entreprise')
      .update({
        email_envoye: true,
        email_erreur: null,
      })
      .eq('id', invitationData.id)

    return jsonResponse({
      success: true,
      message: existingInvitation
        ? 'Invitation renvoyée avec succès.'
        : 'Invitation envoyée avec succès.',
      invitation_saved: true,
      email_sent: true,
    })
  } catch (err) {
    console.error('[invite-company-user] unexpected', err)
    return jsonResponse(
      {
        step: 'unexpected',
        error: 'INTERNAL_ERROR',
        message: "Une erreur interne s'est produite pendant l'envoi de l'invitation.",
      },
      500
    )
  }
})