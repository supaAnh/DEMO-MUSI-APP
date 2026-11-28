const { OAuth2Client } = require('google-auth-library');
const User = require('../User/user.model');
const axios = require('axios');
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

exports.verifyGoogleAccessToken = async (access_token) => {
    const { data } = await axios.get(process.env.API_GOOGLE_USERINFO, {
        headers: {
            Authorization: `Bearer ${access_token}`
        }
    });

    const { email, sub: google_id, picture, name } = data; 
    let user = await User.findOne({ where: { email } });

    if(user) {
        if(!user.providers.includes('google')) { 
            user.providers = [...user.providers, 'google'];
            user.google_id = google_id;
            await user.save();
        }
    } else {
        user = await User.create({
            email: email,
            displayName: name,
            avatar: picture,
            google_id: google_id,
            providers: ['google']
        });
    }
    console.log(`Login Google: ${user.email} `);

    return user;
};