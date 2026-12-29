import {
  defineServicePlugin,
  z,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import { serviceRuntime } from "@brains/sdk/internal/service-runtime";
import {
  createAdminHandlers,
  registerAdministrationWorkspace,
  type AdminHandlers,
} from "./administration-workspace";
import { auditRead, readAudit } from "./audit-workspace";
import {
  cancelInvitation,
  confirmManualDelivery,
  invitationsRead,
} from "./invitations-workspace";
import {
  addGroupMember,
  createPeopleGroup,
  deletePeopleGroup,
  openGroupRoom,
  releaseGroupRoom,
  removeGroupMember,
} from "./group-actions";
import { linkExternalPeer, peersRead } from "./peer-tab-provider";
import {
  attachPersonIdentity,
  deletePerson,
  detachPersonIdentity,
  peopleRead,
  revokePersonPasskey,
  revokePersonSessions,
  unlinkExternalPeer,
  updatePersonRole,
  updatePersonStatus,
} from "./people-actions";
import {
  invitationsOverviewWidget,
  loadInvitationsOverview,
} from "./invitations-overview";

const adminConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$strict
> = z.strictObject({});

export type AdminConfig = z.output<typeof adminConfigSchema>;
export type AdminConfigInput = z.input<typeof adminConfigSchema>;

/**
 * Admin: the headless source owner for the administration workspaces Studio
 * hosts. It composes one Administration workspace from its People,
 * Invitations, Peers and Audit tabs once every plugin has registered, and
 * shows admins the invitations that need attention on the Dashboard, both
 * read from the brain's auth backend.
 */
const adminPackage: ServicePackageDefinition<typeof adminConfigSchema> =
  defineServicePlugin(
    {
      id: "admin",
      config: adminConfigSchema,
      agentSpecialties: {
        admin_act:
          "Manage people, roles, access, passkeys, sessions, identities, groups, rooms, membership, invitations and linked peers.",
      },
      setup: (context): { handlers: AdminHandlers } => ({
        handlers: createAdminHandlers(serviceRuntime(context)),
      }),
    },
    {
      subscriptions: (context) => {
        const runtime = serviceRuntime(context);
        // Where the class registered it: once every plugin has registered.
        runtime.registered(async () => {
          await registerAdministrationWorkspace(
            runtime,
            context.state.handlers,
          );
        });
        return [];
      },
      // The agent reads and acts on access as Administration does, through
      // the same handlers; setup links stay in Studio, never in its words.
      operations: (context) => {
        const runtime = serviceRuntime(context);
        const { people, groups, invitations, peers } = context.state.handlers;
        return [
          peopleRead.bind(context, ({ caller, input }) =>
            people.read(caller, input),
          ),
          invitationsRead.bind(context, ({ input }) => invitations.read(input)),
          peersRead.bind(context, () => peers.read({})),
          auditRead.bind(context, ({ input }) => readAudit(runtime, input)),
          updatePersonRole.bind(
            context,
            ({ caller, input }) => people.updateRole(caller, input),
            ({ input }) => people.prepareUpdateRole(input),
          ),
          updatePersonStatus.bind(
            context,
            ({ caller, input }) => people.updateStatus(caller, input),
            ({ input }) => people.prepareUpdateStatus(input),
          ),
          deletePerson.bind(
            context,
            ({ caller, input }) => people.remove(caller, input),
            ({ input }) => people.prepareRemove(input),
          ),
          revokePersonPasskey.bind(
            context,
            ({ caller, input }) => people.revokePasskey(caller, input),
            ({ input }) => people.prepareRevokePasskey(input),
          ),
          revokePersonSessions.bind(
            context,
            ({ caller, input }) => people.revokeSessions(caller, input),
            ({ input }) => people.prepareRevokeSessions(input),
          ),
          attachPersonIdentity.bind(context, ({ caller, input }) =>
            people.attachIdentity(caller, input),
          ),
          detachPersonIdentity.bind(
            context,
            ({ caller, input }) => people.detachIdentity(caller, input),
            ({ input }) => people.prepareDetachIdentity(input),
          ),
          unlinkExternalPeer.bind(
            context,
            ({ caller, input }) => people.unlinkPeer(caller, input),
            ({ input }) => people.prepareUnlinkPeer(input),
          ),
          createPeopleGroup.bind(context, ({ caller, input }) =>
            groups.create(caller, input),
          ),
          deletePeopleGroup.bind(
            context,
            ({ caller, input }) => groups.remove(caller, input),
            ({ input }) => groups.prepareRemove(input),
          ),
          openGroupRoom.bind(
            context,
            ({ caller, input }) => groups.setRoom(caller, input, true),
            ({ input }) => groups.prepareSetRoom(input, true),
          ),
          releaseGroupRoom.bind(
            context,
            ({ caller, input }) => groups.setRoom(caller, input, false),
            ({ input }) => groups.prepareSetRoom(input, false),
          ),
          addGroupMember.bind(
            context,
            ({ caller, input }) => groups.addMember(caller, input),
            ({ input }) => groups.prepareAddMember(input),
          ),
          removeGroupMember.bind(
            context,
            ({ caller, input }) => groups.removeMember(caller, input),
            ({ input }) => groups.prepareRemoveMember(input),
          ),
          linkExternalPeer.bind(
            context,
            ({ caller, input }) => peers.link(caller, input),
            ({ input }) => peers.prepareLink(input),
          ),
          cancelInvitation.bind(
            context,
            ({ caller, input }) => invitations.cancel(caller, input),
            ({ input }) => invitations.prepareCancel(input),
          ),
          confirmManualDelivery.bind(context, ({ caller, input }) =>
            invitations.confirmDelivery(caller, input),
          ),
        ];
      },
      dashboardWidgets: (context) => {
        const runtime = serviceRuntime(context);
        return [
          invitationsOverviewWidget.bind(context, ({ signal }) =>
            loadInvitationsOverview(runtime, signal),
          ),
        ];
      },
    },
  );

export default adminPackage;
