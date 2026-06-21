import { TextField } from './designSystem';

const Input = ({ text, handleText, ifpass, placeholder }) => {

    //if the input is not for password entry
    if (ifpass != true)
        return (<TextField
            text={text}
            handleText={handleText}
            placeholder={placeholder}
        />);
    else
        return (<TextField
            text={text}
            handleText={handleText}
            ifpass={true}
            placeholder={placeholder}
        />);
};

export default Input;
