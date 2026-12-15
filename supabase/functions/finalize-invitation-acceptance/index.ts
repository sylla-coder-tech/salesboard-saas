import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders,
  })
}

function buildDisplayName(email: string) {
  if (!email) return 'Utilisateur'
  return email.split('@')[0]
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders })
    }

    // La fonction est déployée avec verify_jwt = false : on vérifie la session ici.
    // L'identité (user_id, email) vient UNIQUEMENT du jeton, jamais du corps de la requête.
    const authHeader = req.headers.get('Authorization') || ''
    const accessToken = authHeader.replace(/^Bearer\s+/i, '').trim()
    if (!accessToken) {
      return jsonResponse(
        { error: 'UNAUTHORIZED', message: 'Authentification requise.' },
        401
      )
    }

    const { invitation_token } = await req.json()

    if (!invitation_token) {
      return jsonResponse(
        {
          error: 'PARAMS_MISSING',
          message: "Le token d'invitation est obligatoire.",
        },
        400
      )
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    )

    const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(accessToken)
    const authUser = authData?.user
    if (authError || !authUser?.email) {
      return jsonResponse(
        { error: 'UNAUTHORIZED', message: 'Session invalide ou expirée.' },
        401
      )
    }

    const user_id = authUser.id
    const cleanEmail = String(authUser.email).trim().toLowerCase()

    const { data: invitation, error: invitationError } = await supabaseAdmin
      .from('invitations_entreprise')
      .select('*')
      .eq('token', String(invitation_token).trim())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (invitationError) {
      return jsonResponse(
        {
          error: 'INVITATION_LOAD_FAILED',
          message: "Impossible de charger l'invitation.",
        },
        400
      )
    }

    if (!invitation) {
      return jsonResponse(
        {
          error: 'INVITATION_NOT_FOUND',
          message: 'Invitation introuvable.',
        },
        404
      )
    }

    if (String(invitation.email || '').trim().toLowerCase() !== cleanEmail) {
      return jsonResponse(
        {
          error: 'EMAIL_MISMATCH',
          message: "L'email connecté ne correspond pas à l'email invité.",
        },
        400
      )
    }

    if (invitation.statut !== 'en_attente') {
      return jsonResponse(
        {
          error: 'INVITATION_NOT_AVAILABLE',
          message: "Cette invitation n'est plus disponible.",
        },
        400
      )
    }

    if (invitation.expire_at && new Date(invitation.expire_at).getTime() < Date.now()) {
      return jsonResponse(
        {
          error: 'INVITATION_EXPIRED',
          message: 'Cette invitation a expiré.',
        },
        400
      )
    }

    // Réserver l'invitation de façon atomique : si deux requêtes arrivent en même
    // temps avec le même token, une seule passe le filtre statut = 'en_attente'.
    const { data: claimed, error: claimError } = await supabaseAdmin
      .from('invitations_entreprise')
      .update({ statut: 'acceptee' })
      .eq('id', invitation.id)
      .eq('statut', 'en_attente')
      .select('id')
      .maybeSingle()

    if (claimError || !claimed) {
      return jsonResponse(
        {
          error: 'INVITATION_NOT_AVAILABLE',
          message: "Cette invitation n'est plus disponible.",
        },
        400
      )
    }

    // En cas d'échec plus bas, on remet l'invitation en attente pour pouvoir réessayer.
    const releaseInvitation = () =>
      supabaseAdmin
        .from('invitations_entreprise')
        .update({ statut: 'en_attente' })
        .eq('id', invitation.id)

    const nomComplet = buildDisplayName(cleanEmail)

    const { error: profileError } = await supabaseAdmin
      .from('profils')
      .upsert(
        {
          id: user_id,
          entreprise_id: invitation.entreprise_id,
          role: invitation.role,
          nom_complet: nomComplet,
        },
        { onConflict: 'id' }
      )

    if (profileError) {
      console.error('[finalize-invitation-acceptance]', profileError)
      await releaseInvitation()
      return jsonResponse(
        {
          error: 'PROFILE_UPDATE_FAILED',
          message: 'Erreur lors de la mise à jour du profil.',
        },
        400
      )
    }

    const { error: memberError } = await supabaseAdmin
      .from('membres_entreprise')
      .upsert(
        {
          entreprise_id: invitation.entreprise_id,
          user_id,
          role: invitation.role,
          statut: 'actif',
          email: cleanEmail,
        },
        { onConflict: 'entreprise_id,user_id' }
      )

    if (memberError) {
      console.error('[finalize-invitation-acceptance]', memberError)
      await releaseInvitation()
      return jsonResponse(
        {
          error: 'MEMBER_UPSERT_FAILED',
          message: "Erreur lors de l'ajout dans les membres d'entreprise.",
        },
        400
      )
    }

    return jsonResponse({
      success: true,
      message: 'Compte activé avec succès.',
    })
  } catch (err) {
    console.error('[finalize-invitation-acceptance] unexpected', err)
    return jsonResponse(
      {
        error: 'INTERNAL_ERROR',
        message: "Une erreur interne s'est produite pendant l'activation.",
      },
      500
    )
  }
})