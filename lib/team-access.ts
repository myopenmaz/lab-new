export function canPreviewTeamPdf(admin:any){
 return !!admin?.admin_users?.active&&!admin.admin_users.archived_at&&!admin.admin_users.must_change_password&&['member','co_leader','leader','primary_admin'].includes(admin.admin_users.role);
}
