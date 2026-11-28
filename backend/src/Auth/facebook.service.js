const axios = require('axios');
const User = require('../User/user.model');

exports.verifyFacebookToken = async (accessToken) => {
    const { data } = await axios.get(process.env.API_FACEBOOK_URL, {
        params: {
            fields: 'id,name,email,picture.type(large)', 
            access_token: accessToken
        }
    });

    const { id: facebook_id, email, name, picture } = data;

    if(!email) throw new Error('Cần cấp quyền truy cập email từ Facebook!');

    let user = await User.findOne({ where: { email } });

    if(user) {
        if(!user.providers.includes('facebook')) {
            user.providers = [...user.providers, 'facebook'];
            user.facebook_id = facebook_id;
            await user.save();
        }
    } else {
        user = await User.create({
            email: email,
            displayName: name,
            avatar: picture?.data?.url,
            facebook_id: facebook_id,
            providers: ['facebook']
        });
    }
    console.log(`Login Facebook: ${user.email}`);

    return user;
};