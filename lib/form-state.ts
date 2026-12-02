/** What a form's Server Action returns: nothing on success (it usually redirects), or an error to show. */
export type FormState = { readonly error?: string; readonly ok?: string } | undefined;
