// import * as clipboard from 'expo-clipboard';
import { AppState } from 'react-native';
import {
    connectAndJoinSocket,
    createClipSyncSocket,
    emitClipboardMessage,
} from './socket/socketClient';

//create a socket connection
const socket = createClipSyncSocket();

const emitCopiedMessage = async (content) => {
    if (!content) {
        return;
    }

    try {
        await connectAndJoinSocket(socket);
        emitClipboardMessage(socket, content);
    } catch (error) {
        console.log('[background] Error in socket connection: ', error);
    }
};

const MyHeadlessTask = async (taskData = {}) => {
    if (taskData.clipboardContent) {
        await emitCopiedMessage(taskData.clipboardContent);
        return;
    }

    if (AppState.currentState === 'background') {
        console.log('[background] App is Background!');

        if (!socket.connected) {
            socket.io.on('ping', () => {
                console.log('[background] socket is working and receiving packets of data!');
            });

            socket.io.on('error', (error) => {
                console.log('[background] Error in socket connection: ', error);
                socket.connect();
            });

            socket.on('connect', () => {
                console.log('[background] successfully connected to socket!');
            });

            try {
                await connectAndJoinSocket(socket);
            } catch (error) {
                console.log('[background] Error in socket connection: ', error);
            }
        }

        // console.log("text in clipboard :", text)

        // // Stringify the text before storing it in AsyncStorage
        // const stringifiedText = JSON.stringify(text);

        // const storedClipboard = await AsyncStorage.getItem('clipboard');

        // if (stringifiedText !== storedClipboard) {
        //     // Clipboard has changed
        //     console.log('Clipboard changed: ', text);

        //     // Save the new clipboard content as a string
        //     await AsyncStorage.setItem('clipboard', stringifiedText);
        // }
    }
};

export default MyHeadlessTask;
