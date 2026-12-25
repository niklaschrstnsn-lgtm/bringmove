import Profile from '@/screens/Profile';
import { MyProfile } from '@/screens/MyProfile';
import { useCommunityBar } from '@/lib/groups';

export default function ProfileTab() { return useCommunityBar() ? <MyProfile /> : <Profile />; }
