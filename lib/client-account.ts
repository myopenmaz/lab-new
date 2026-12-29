// Explicit client boundary: database fields, including password hashes, stay server-side.
export function clientAdminAccount(user:any){
 return {
  id:user.id,username:user.username,display_name:user.display_name,
  member_code:user.member_code,role:user.role,active:user.active,
  archived_at:user.archived_at,must_change_password:user.must_change_password
 };
}
