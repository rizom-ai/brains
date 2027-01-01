import { escapeHtml } from "@brains/utils/string-utils";
import { htmlResponse, safeRelativeReturnTo } from "./http-responses";
import { renderAuthPage } from "./page-shell";
import type { ValidAuthorizationRequest } from "./types";

const INLINE_SCRIPT_UNSAFE = /[<>&\u2028\u2029]/g;

/**
 * Serialize a value as a JavaScript literal for an inline `<script>`.
 * JSON.stringify alone leaves `<`, `>`, `&` and the line separators as-is,
 * which lets a value end the script element or the statement it sits in.
 */
export function inlineScriptValue(value: string): string {
  return JSON.stringify(value).replace(
    INLINE_SCRIPT_UNSAFE,
    (character) =>
      `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

/** In the drawing beside a passkey page: the passkey meets this brain. */
const PASSKEY_JOINT = "Your passkey";

export function renderInactiveSetupPage(nonce: string): string {
  return renderAuthPage(
    {
      title: "Setup link inactive",
      label: "Setup link",
      heading: "This setup link is no longer active",
      body: `<p class="lede">This brain uses passkeys, not passwords. If setup was completed, sign in with the passkey saved on your device or in your password manager.</p>
        <p>If you were sent more than one link, use the newest: each new link ends the one before it.</p>
        <div class="actions"><a class="button" href="/login">Sign in with a passkey</a></div>
        <p class="help">If that passkey is unavailable, ask your brain administrator for a replacement setup link. The old invitation link cannot be reused.</p>`,
    },
    nonce,
  );
}

export function renderSetupSessionConflictPage(
  returnTo: string,
  nonce: string,
): string {
  const continueHref = `/logout?return_to=${encodeURIComponent(returnTo)}`;
  return renderAuthPage(
    {
      title: "Different account signed in",
      label: "Setup link",
      heading: "Another account is already signed in",
      body: `<p class="lede">This setup link belongs to a different account. Registration has not started, so your current session is still protected.</p>
        <p>Open the setup link in a private window on the intended person’s device. If this is their device, sign out the current account first.</p>
        <form method="post" action="${escapeHtml(continueHref)}"><div class="actions"><button type="submit">Sign out and continue</button></div></form>`,
    },
    nonce,
  );
}

/** The sign-out choice exists only on the main site, where `/logout` lives. */
export function renderPreviewAdminsOnlyPage(
  nonce: string,
  siteHref: string,
  signInAgainPath?: string,
): string {
  const switchAccount = signInAgainPath
    ? `<form method="post" action="${escapeHtml(`/logout?return_to=${encodeURIComponent(signInAgainPath)}`)}"><button type="submit" class="quiet">Sign out and sign in as an admin</button></form>`
    : "";
  return renderAuthPage(
    {
      title: "Preview for admins",
      label: "Preview",
      heading: "The preview is for admins",
      body: `<p class="lede">The preview includes drafts, so only this brain’s admins can open it. The account you’re signed in with isn’t an admin.</p>
        <p>The published site is open to everyone.</p>
        <div class="actions">
          <a class="button" href="${escapeHtml(siteHref)}">Go to the site</a>
          ${switchAccount}
        </div>`,
    },
    nonce,
  );
}

/** Tells someone whose browser has no passkeys, before they try. */
function passkeyControlScript(id: string): string {
  return `const passkeyControl = document.getElementById('${id}');
    const passkeyStatus = document.getElementById('status');
    if (!window.PublicKeyCredential) {
      passkeyControl.disabled = true;
      say(passkeyStatus, 'This browser cannot use passkeys. Open this page in another browser or on another device.', 'error');
    }`;
}

export function renderSetupPage(
  setupToken: string,
  nonce: string,
  homePath = "/",
  { throughBrain = false }: { throughBrain?: boolean } = {},
): string {
  return renderAuthPage(
    {
      title: "Set up passkey",
      label: "Set up",
      heading: "Set up your brain passkey",
      joint: PASSKEY_JOINT,
      body: `<p class="lede">Register your passkey for this brain.</p>
        <div class="actions"><button type="button" id="register">Register passkey</button></div>
        <p id="status" role="status"></p>
        ${throughBrain ? brainForm("Or use a brain you already have. You then sign in here through it, without a passkey for this brain.", "Use your brain") : ""}`,
      script: `${webauthnBrowserHelpers()}
    ${passkeyControlScript("register")}
    passkeyControl.addEventListener('click', () => attempt(passkeyControl, passkeyStatus, 'Waiting for your passkey…', async () => {
      const setupToken = ${inlineScriptValue(setupToken)};
      const options = await fetchJSON('/webauthn/register/options?setup_token=' + encodeURIComponent(setupToken), { method: 'POST' });
      const credential = await navigator.credentials.create({ publicKey: prepareCreationOptions(options) });
      await fetchJSON('/webauthn/register/verify?setup_token=' + encodeURIComponent(setupToken), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(credentialToJSON(credential)),
      });
      say(passkeyStatus, 'Passkey registered. You are signed in.');
      location.href = ${inlineScriptValue(homePath)};
    }));
    ${throughBrain ? brainFormScript(`mode: 'join', setupToken: ${inlineScriptValue(setupToken)}`) : ""}`,
    },
    nonce,
  );
}

/** Where someone says which brain is theirs. */
function brainForm(text: string, button: string): string {
  return `<form id="brain-sign-in" class="other">
          <p>${text}</p>
          <label for="brain-domain">Your brain’s domain</label>
          <div class="field">
            <input id="brain-domain" name="domain" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" placeholder="yourbrain.example" required />
            <button type="submit" class="quiet">${button}</button>
          </div>
          <p id="brain-status" role="status"></p>
        </form>`;
}

/** Sends them to that brain; `fields` are script, not text. */
function brainFormScript(fields: string): string {
  return `const brainForm = document.getElementById('brain-sign-in');
    brainForm.addEventListener('submit', (event) => {
      event.preventDefault();
      attempt(brainForm.querySelector('button'), document.getElementById('brain-status'), 'Finding your brain…', async () => {
        const answer = await fetchJSON('/auth/brain-sign-in/start', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            domain: document.getElementById('brain-domain').value,
            ${fields},
          }),
        });
        location.href = answer.location;
      });
    });`;
}

export function renderLoginPage(
  returnTo: string,
  nonce: string,
  title = "Passkey login",
): string {
  return renderAuthPage(
    {
      title,
      label: "Sign in",
      heading: title,
      joint: PASSKEY_JOINT,
      body: `<p class="lede">This brain uses passkeys, not passwords. Choose the passkey saved for this brain on your device or in your password manager.</p>
        <div class="actions"><button type="button" id="login">Choose passkey</button></div>
        <p id="status" role="status"></p>
        ${brainForm("Or sign in with your brain, if you linked it to your account here.", "Sign in with your brain")}
        <p class="help">Can’t access your passkey? Ask your brain administrator for a replacement setup link.</p>`,
      script: `${webauthnBrowserHelpers()}
    ${passkeyControlScript("login")}
    passkeyControl.addEventListener('click', () => attempt(passkeyControl, passkeyStatus, 'Waiting for your passkey…', async () => {
      const options = await fetchJSON('/webauthn/auth/options', { method: 'POST' });
      const credential = await navigator.credentials.get({ publicKey: prepareRequestOptions(options) });
      await fetchJSON('/webauthn/auth/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(credentialToJSON(credential)),
      });
      location.href = ${inlineScriptValue(returnTo)};
    }));
    ${brainFormScript(`mode: 'sign-in', returnTo: ${inlineScriptValue(returnTo)}`)}`,
    },
    nonce,
  );
}

function webauthnBrowserHelpers(): string {
  return `
    function base64urlToBuffer(value) {
      const padded = value + '='.repeat((4 - value.length % 4) % 4);
      const base64 = padded.replace(/-/g, '+').replace(/_/g, '/');
      const binary = atob(base64);
      return Uint8Array.from(binary, c => c.charCodeAt(0));
    }
    function bufferToBase64url(buffer) {
      const bytes = new Uint8Array(buffer);
      let binary = '';
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
    }
    function prepareCreationOptions(options) {
      return {
        ...options,
        challenge: base64urlToBuffer(options.challenge),
        user: { ...options.user, id: base64urlToBuffer(options.user.id) },
        excludeCredentials: (options.excludeCredentials || []).map(credential => ({
          ...credential,
          id: base64urlToBuffer(credential.id),
        })),
      };
    }
    function prepareRequestOptions(options) {
      return {
        ...options,
        challenge: base64urlToBuffer(options.challenge),
        allowCredentials: (options.allowCredentials || []).map(credential => ({
          ...credential,
          id: base64urlToBuffer(credential.id),
        })),
      };
    }
    function encodeResponseField(response, output, key) {
      const value = response[key];
      if (value instanceof ArrayBuffer) output[key] = bufferToBase64url(value);
      else if (value !== null && value !== undefined) output[key] = value;
    }
    function credentialToJSON(credential) {
      const source = credential.response;
      const response = {};

      // Authenticator response fields are exposed as WebIDL attributes, not
      // enumerable object keys, so copy the known registration/authentication
      // fields explicitly.
      encodeResponseField(source, response, 'clientDataJSON');
      encodeResponseField(source, response, 'attestationObject');
      encodeResponseField(source, response, 'authenticatorData');
      encodeResponseField(source, response, 'signature');
      encodeResponseField(source, response, 'userHandle');

      if (typeof source.getTransports === 'function') {
        response.transports = source.getTransports();
      }
      if (typeof source.getAuthenticatorData === 'function') {
        response.authenticatorData = bufferToBase64url(source.getAuthenticatorData());
      }
      if (typeof source.getPublicKey === 'function') {
        const publicKey = source.getPublicKey();
        if (publicKey) response.publicKey = bufferToBase64url(publicKey);
      }
      if (typeof source.getPublicKeyAlgorithm === 'function') {
        response.publicKeyAlgorithm = source.getPublicKeyAlgorithm();
      }

      return {
        id: credential.id,
        rawId: bufferToBase64url(credential.rawId),
        type: credential.type,
        response,
        clientExtensionResults: credential.getClientExtensionResults(),
        authenticatorAttachment: credential.authenticatorAttachment,
      };
    }
    async function fetchJSON(url, init) {
      const response = await fetch(url, init);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error_description || body.error || response.statusText);
      return body;
    }
  `;
}

function renderScopeItems(scope: string | undefined): string {
  const scopes = scope?.split(/\s+/).filter(Boolean) ?? [];
  if (scopes.length === 0) {
    return renderScopeItem(
      "Sign-in only",
      "Issue an authorization code without additional requested scopes.",
    );
  }

  return scopes
    .map((requestedScope) => {
      const copy = getScopeCopy(requestedScope);
      return renderScopeItem(copy.title, copy.description);
    })
    .join("\n        ");
}

function renderScopeItem(title: string, description: string): string {
  return `<li><b>${escapeHtml(title)}</b><span>${escapeHtml(description)}</span></li>`;
}

function getScopeCopy(scope: string): { title: string; description: string } {
  switch (scope) {
    case "openid":
      return {
        title: "Sign in",
        description: "Identify this browser session to the OAuth client.",
      };
    case "profile":
      return {
        title: "Basic profile",
        description:
          "Share the authenticated user's local profile subject with the client.",
      };
    case "email":
      return {
        title: "Email address",
        description: "Share the verified email address when one is configured.",
      };
    case "offline_access":
      return {
        title: "Offline access",
        description: "Allow the client to refresh access without asking again.",
      };
    case "mcp":
      return {
        title: "MCP access",
        description: "Use Model Context Protocol tools exposed by this brain.",
      };
    default:
      return {
        title: scope,
        description: "Requested by the OAuth client.",
      };
  }
}

/** How a sign-in for another brain is put: its host and the person. */
export interface SignInPrompt {
  host: string;
  name: string;
}

export function renderAuthorizePage(
  params: ValidAuthorizationRequest,
  approvalToken: string,
  nonce: string,
  signIn?: SignInPrompt,
): string {
  const scopeItems = renderScopeItems(params.scope);
  const hidden = {
    response_type: "code",
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    code_challenge: params.codeChallenge,
    code_challenge_method: "S256",
    approval_token: approvalToken,
    ...(params.scope ? { scope: params.scope } : {}),
    ...(params.state ? { state: params.state } : {}),
    ...(params.nonce ? { nonce: params.nonce } : {}),
  };
  const approve = `<form method="post" action="/authorize">
          ${Object.entries(hidden)
            .map(
              ([name, value]) =>
                `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}" />`,
            )
            .join("\n          ")}
          <div class="actions"><button type="submit">Approve and continue</button></div>
        </form>`;

  if (signIn) {
    return renderAuthPage(
      {
        title: `Sign in to ${signIn.host}`,
        label: "Sign in",
        heading: `Sign in to ${signIn.host} as ${signIn.name}?`,
        joint: signIn.host,
        body: `<p class="lede"><b>${escapeHtml(signIn.host)}</b> will know you as your account on this brain, and nothing else. This brain remembers your answer; you can remove it on your Account page.</p>
        ${approve}`,
      },
      nonce,
    );
  }
  return renderAuthPage(
    {
      title: `Authorize ${params.clientName}`,
      label: "Authorize",
      heading: `Authorize ${params.clientName}?`,
      joint: params.clientName,
      body: `<p class="lede"><b>${escapeHtml(params.clientName)}</b> is requesting access to this brain.</p>
        <p class="note">After approval, the client will return to: <code>${escapeHtml(params.redirectUri)}</code></p>
        <p>Requested permissions:</p>
        <ul class="scopes">
          ${scopeItems}
        </ul>
        ${approve}`,
    },
    nonce,
  );
}

/**
 * A round trip through another brain that did not end in a link or a
 * sign-in: what went wrong, and the passkey as the way in.
 */
export function renderBrainSignInFailurePage(
  input: {
    message: string;
    mode: "link" | "sign-in" | "join" | undefined;
    returnTo: string;
  },
  nonce: string,
): string {
  const next =
    input.mode === "link"
      ? `<a class="button" href="${escapeHtml(input.returnTo)}">Back to your account</a>`
      : input.mode === "join"
        ? `<a class="button" href="${escapeHtml(input.returnTo)}">Back to the invitation</a>`
        : `<a class="button" href="/login?return_to=${encodeURIComponent(input.returnTo)}">Sign in with your passkey</a>`;
  const title = input.mode === "link" ? "Linking failed" : "Sign-in failed";
  return renderAuthPage(
    {
      title,
      label: input.mode === "link" ? "Your brain" : "Sign in",
      heading: title,
      body: `<p class="lede">${escapeHtml(input.message)}</p>
        <div class="actions">${next}</div>`,
    },
    nonce,
  );
}

export function unauthorizedHtmlResponse(request: Request): Response {
  const url = new URL(request.url);
  const returnTo = safeRelativeReturnTo(`${url.pathname}${url.search}`);
  return htmlResponse(
    (nonce) => renderLoginPage(returnTo, nonce, "Passkey login required"),
    401,
  );
}
