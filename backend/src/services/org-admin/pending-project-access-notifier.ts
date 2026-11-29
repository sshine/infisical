import { ProjectMembershipRole } from "@app/db/schemas";
import type { TProjectAccessNotifier } from "@app/domains/platform/projects/ce/module";

import { TNotificationServiceFactory } from "../notification/notification-service";
import { NotificationType } from "../notification/notification-types";
import { TProjectMembershipDALFactory } from "../project-membership/project-membership-dal";
import { SmtpTemplates, TSmtpService } from "../smtp/smtp-service";

// TODO(in-app-notifications): replace with the In-app Notifications domain's notifier before this branch's PR is raised.
// Until then it tells the project's other admins the way it always has: an in-app notification and an email.
export const PendingProjectAccessNotifier = ({
  projectMembershipDAL,
  notificationService,
  smtpService
}: {
  projectMembershipDAL: Pick<TProjectMembershipDALFactory, "findAllProjectMembers">;
  notificationService: Pick<TNotificationServiceFactory, "createUserNotifications">;
  smtpService: Pick<TSmtpService, "sendMail">;
}): TProjectAccessNotifier => ({
  notifyOrgAdminSelfGrant: async ({ project, orgAdminUserId }) => {
    const projectMembers = await projectMembershipDAL.findAllProjectMembers(project.id);
    const projectAdmins = projectMembers.filter(
      (member) =>
        member.roles.some((role) => role.role === ProjectMembershipRole.Admin) && member.userId !== orgAdminUserId
    );
    const adminEmails = projectAdmins.map((member) => member.user.email!).filter(Boolean);
    const actorEmail = projectMembers.find((member) => member.userId === orgAdminUserId)?.user?.username;
    if (!actorEmail) return;

    await notificationService.createUserNotifications(
      projectAdmins.map((member) => ({
        userId: member.userId,
        orgId: project.orgId,
        type: NotificationType.DIRECT_PROJECT_ACCESS_ISSUED_TO_ADMIN,
        title: "Direct Project Access Issued",
        body: `The organization admin **${actorEmail}** has self-issued direct access to the project **${project.name}**.`
      }))
    );
    if (adminEmails.length) {
      await smtpService.sendMail({
        template: SmtpTemplates.OrgAdminProjectDirectAccess,
        recipients: adminEmails,
        subjectLine: "Organization Admin Project Direct Access Issued",
        substitutions: { projectName: project.name, email: actorEmail }
      });
    }
  }
});
