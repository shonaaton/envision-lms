import { redirect } from "next/navigation";

// There is no "all groups" page of its own: the group list lives on /classrooms.
// Keeps old links and bookmarks to /classrooms/groups working.
export default function ClassroomGroupsIndex() {
  redirect("/classrooms");
}
