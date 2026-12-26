import { C } from '@/lib/theme';
import { Stack } from 'expo-router';
export default function DriverLayout() { return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.card } }} />; }
