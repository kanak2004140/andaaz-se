// Amazon Cognito (User Pool) sign-up / login, via amazon-cognito-identity-js (SRP: the password never leaves the device).
import { CognitoUserPool, CognitoUser, AuthenticationDetails, CognitoUserAttribute } from 'amazon-cognito-identity-js'

const POOL_ID = (import.meta.env.VITE_USER_POOL_ID || '').trim()
const CLIENT_ID = (import.meta.env.VITE_USER_POOL_CLIENT_ID || '').trim()

export const authEnabled = Boolean(POOL_ID && CLIENT_ID)
const pool = authEnabled ? new CognitoUserPool({ UserPoolId: POOL_ID, ClientId: CLIENT_ID }) : null

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/

const FRIENDLY = {
  UsernameExistsException: 'That username is taken. Try another one.',
  UserNotFoundException: 'Wrong username or password.',
  NotAuthorizedException: 'Wrong username or password.',
  CodeMismatchException: 'That code is not right. Check the email and try again.',
  ExpiredCodeException: 'That code has expired. Ask for a new one.',
  InvalidPasswordException: 'Password must be at least 8 characters.',
  LimitExceededException: 'Too many tries. Please wait a few minutes and try again.',
  TooManyRequestsException: 'Too many tries. Please wait a minute and try again.',
  TooManyFailedAttemptsException: 'Too many tries. Please wait a few minutes and try again.',
  AliasExistsException: 'An account with this email already exists. Log in instead.',
  InvalidParameterException: null, // use Cognito's own message
  NetworkError: "We couldn't reach the login service. Check your connection.",
}

export function friendly(err) {
  if (!err) return 'Something went wrong. Please try again.'
  if (err.code === 'NotAuthorizedException' && /already confirmed/i.test(err.message)) return 'This account is already verified. Log in.'
  if (err.code === 'NotAuthorizedException' && /disabled/i.test(err.message)) return 'This account is disabled.'
  const msg = FRIENDLY[err.code]
  return msg || err.message || 'Something went wrong. Please try again.'
}

const cb = (resolve, reject) => (err, res) => (err ? reject(err) : resolve(res))
const cognitoUser = (username) => new CognitoUser({ Username: username.trim(), Pool: pool })

function need() {
  if (!pool) throw new Error('Accounts are not set up for this app yet.')
}

export function signUp({ username, email, password }) {
  need()
  const attrs = [new CognitoUserAttribute({ Name: 'email', Value: email.trim() })]
  return new Promise((resolve, reject) => pool.signUp(username.trim().toLowerCase(), password, attrs, null, cb(resolve, reject)))
}

export function confirmSignUp(username, code) {
  need()
  return new Promise((resolve, reject) => cognitoUser(username).confirmRegistration(code.trim(), true, cb(resolve, reject)))
}

export function resendCode(username) {
  need()
  return new Promise((resolve, reject) => cognitoUser(username).resendConfirmationCode(cb(resolve, reject)))
}

/** Log in with a username OR the verified email. */
export function signIn(login, password) {
  need()
  const user = cognitoUser(login.includes('@') ? login : login.toLowerCase())
  return new Promise((resolve, reject) =>
    user.authenticateUser(new AuthenticationDetails({ Username: user.getUsername(), Password: password }), {
      onSuccess: (session) => resolve(sessionInfo(session)),
      onFailure: reject,
      newPasswordRequired: () => reject(Object.assign(new Error('Please reset your password with "Forgot password".'), { code: 'NewPasswordRequired' })),
    }),
  )
}

export function forgotPassword(login) {
  need()
  return new Promise((resolve, reject) =>
    cognitoUser(login.includes('@') ? login : login.toLowerCase()).forgotPassword({
      onSuccess: resolve,
      onFailure: reject,
      inputVerificationCode: resolve,
    }),
  )
}

export function confirmPassword(login, code, newPassword) {
  need()
  return new Promise((resolve, reject) =>
    cognitoUser(login.includes('@') ? login : login.toLowerCase()).confirmPassword(code.trim(), newPassword, {
      onSuccess: resolve,
      onFailure: reject,
    }),
  )
}

export function signOut() {
  pool?.getCurrentUser()?.signOut()
}

function sessionInfo(session) {
  const p = session.getIdToken().decodePayload()
  return { username: p['cognito:username'], email: p.email || '', token: session.getIdToken().getJwtToken() }
}

/** The current session (refreshed if the ID token expired), or null for a guest. */
export function currentSession() {
  const user = pool?.getCurrentUser()
  if (!user) return Promise.resolve(null)
  return new Promise((resolve) =>
    user.getSession((err, session) => {
      if (err || !session?.isValid()) return resolve(null)
      resolve(sessionInfo(session))
    }),
  )
}

/** Fresh ID token for API calls (null = guest). */
export async function idToken() {
  try {
    return (await currentSession())?.token || null
  } catch {
    return null
  }
}
