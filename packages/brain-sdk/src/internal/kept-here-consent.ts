/**
 * Internal, first-party only: the agreement that a public entry leaves the
 * site, which a write to it carries. An architecture rule names the modules
 * that may import this one: those that ask a person first, or read a file in
 * which a person states it. No public entry exports it.
 */
export { withKeptHereConsent } from "@brains/entity-service/kept-here-consent";
