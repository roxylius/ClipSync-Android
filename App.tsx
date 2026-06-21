import { useState, useEffect } from 'react';
import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NetworkProvider } from 'react-native-offline';
import { TamaguiProvider, Theme } from 'tamagui';
import tamaguiConfig from './tamagui.config';

//routes or elements of stack
import Signup from './screens/signup';
import Clipboard from './screens/clipboard';
import Login from './screens/login';
import Settings from './screens/settings';


const Stack = createNativeStackNavigator();

const App = () => {

  //handle if user already logged in
  const [isLogin, setIsLogin] = useState<boolean | null>(null);

  useEffect(() => {
    // Check if the user is logged in by reading from AsyncStorage
    const checkLoginStatus = async () => {
      try {
        const userId = await AsyncStorage.getItem("id");
        console.log(userId);
        if (userId) {
          setIsLogin(true);
        } else {
          setIsLogin(false);
          console.log("Not logged in, redirecting to signup screen");
        }
      } catch (error) {
        console.log('Unable to read saved login state:', error);
        setIsLogin(false);
      }
    };

    checkLoginStatus();
  }, []); // Make sure to include navigation in the dependency array

  if (isLogin === null) {
    return null;
  }

  return (
    <TamaguiProvider config={tamaguiConfig} defaultTheme="dark">
      <Theme name="dark">
      <NetworkProvider>
        <NavigationContainer >
          <SafeAreaProvider >
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              {isLogin ? <Stack.Screen name="home" component={Clipboard} /> : <Stack.Screen name="signup" component={Signup} />}
              {!isLogin ? <Stack.Screen name="home" component={Clipboard} /> : <Stack.Screen name="signup" component={Signup} />}
              <Stack.Screen name="login" component={Login} />
              <Stack.Screen name="settings" component={Settings} />
            </Stack.Navigator>
          </SafeAreaProvider>
        </NavigationContainer>
      </NetworkProvider >
      </Theme>
    </TamaguiProvider>
  );
}

export default App;
